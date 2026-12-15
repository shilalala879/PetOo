import { and, desc, eq, ne, sql } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from './index.ts';
import {
  bookings,
  businessAvailability,
  businessChatConversations,
  businessChatMessages,
  businessCustomers,
  businesses,
  businessStaff,
  pets,
  reviews,
  services,
  users,
} from './schema.ts';
import { validateTimezone } from './care.ts';
import {
  createPortalNotification,
  minutesToHhMm,
  normalizeHhMm,
  PortalAuthorizationError,
  PortalConflictError,
  PortalNotFoundError,
  PortalValidationError,
  timeToMinutes,
} from './vetPortal.ts';
import {
  appendBusinessAuditLog,
  ensureBusinessMemberUser,
  requireBusinessMemberAccess,
} from './businessMarketplace.ts';
import { createSignedMediaUrl } from '../lib/storage.ts';
import { getUserByFirebaseUid, syncAuthenticatedUser } from './users.ts';

const businessSlotLocks = new Map<string, Promise<unknown>>();

async function withBusinessDateLock<T>(
  businessId: string,
  bookingDate: string,
  fn: (tx: typeof db) => Promise<T>,
): Promise<T> {
  const key = `biz:${businessId}:${bookingDate}`;
  const prev = businessSlotLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  businessSlotLocks.set(key, prev.then(() => current));

  await prev;
  try {
    return await db.transaction(async (tx) => {
      if (typeof (tx as any).execute === 'function') {
        await (tx as any).execute(sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`);
      }
      return fn(tx as unknown as typeof db);
    });
  } finally {
    release();
    if (businessSlotLocks.get(key) === current) {
      businessSlotLocks.delete(key);
    }
  }
}

function getIsoWeekdayFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function getTodayUtcDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildUtcScheduledAt(bookingDate: string, startTime: string): Date {
  const hhmm = normalizeHhMm(startTime);
  return new Date(`${bookingDate}T${hhmm}:00.000Z`);
}

function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

const ACTIVE_BOOKING_STATUSES = new Set(['pending', 'confirmed', 'rescheduled']);

// ============================================================================
// AVAILABILITY & HOLIDAY / SERVICE / STAFF SLOT MANAGEMENT
// ============================================================================

export async function listBusinessAvailability(decodedToken: DecodedIdToken) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const [rules, bizServices, bizStaff] = await Promise.all([
    db
      .select()
      .from(businessAvailability)
      .where(eq(businessAvailability.businessId, business.id))
      .orderBy(desc(businessAvailability.createdAt)),
    db.select().from(services).where(eq(services.businessId, business.id)),
    db.select().from(businessStaff).where(eq(businessStaff.businessId, business.id)),
  ]);

  const serviceMap = new Map(bizServices.map((s) => [s.id, s]));
  const staffMap = new Map(bizStaff.map((st) => [st.id, st]));

  return rules.map((r) => ({
    ...r,
    serviceName: r.serviceId ? serviceMap.get(r.serviceId)?.name ?? null : null,
    staffName: r.staffId ? staffMap.get(r.staffId)?.fullName ?? null : null,
  }));
}

export async function createBusinessAvailabilityRule(
  decodedToken: DecodedIdToken,
  input: {
    serviceId?: string | null;
    staffId?: string | null;
    dayOfWeek?: number | null;
    specificDate?: string | null;
    startTime: string;
    endTime: string;
    slotDurationMinutes?: number;
    maxConcurrentBookings?: number;
    timezone?: string;
    isAvailable?: boolean;
    blockReason?: string | null;
  },
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const startMins = timeToMinutes(input.startTime);
  const endMins = timeToMinutes(input.endTime);
  if (endMins <= startMins) {
    throw new PortalValidationError('End time must be after start time.');
  }

  if (input.dayOfWeek === null && !input.specificDate) {
    throw new PortalValidationError('Specify either a day of the week or a specific date.');
  }
  if (input.dayOfWeek === undefined && !input.specificDate) {
    throw new PortalValidationError('Specify either a day of the week or a specific date.');
  }

  const timezone = input.timezone?.trim() || business.timezone || 'Asia/Kolkata';
  if (!validateTimezone(timezone)) {
    throw new PortalValidationError('Invalid timezone.');
  }

  if (input.serviceId) {
    const svcRows = await db
      .select()
      .from(services)
      .where(and(eq(services.id, input.serviceId), eq(services.businessId, business.id)))
      .limit(1);
    if (!svcRows[0]) {
      throw new PortalNotFoundError('Selected service does not belong to this business.');
    }
  }

  if (input.staffId) {
    const stRows = await db
      .select()
      .from(businessStaff)
      .where(and(eq(businessStaff.id, input.staffId), eq(businessStaff.businessId, business.id)))
      .limit(1);
    if (!stRows[0]) {
      throw new PortalNotFoundError('Selected staff member does not belong to this business.');
    }
  }

  const isAvail = input.isAvailable !== false;

  // Prevent overlapping positive availability windows for identical scope
  if (isAvail) {
    const existing = await db
      .select()
      .from(businessAvailability)
      .where(eq(businessAvailability.businessId, business.id));

    for (const rule of existing) {
      if (!rule.isAvailable) continue;
      if ((rule.serviceId ?? null) !== (input.serviceId ?? null)) continue;
      if ((rule.staffId ?? null) !== (input.staffId ?? null)) continue;
      const sameDay =
        (input.specificDate && rule.specificDate === input.specificDate) ||
        (input.dayOfWeek !== undefined &&
          input.dayOfWeek !== null &&
          rule.dayOfWeek === input.dayOfWeek &&
          !rule.specificDate &&
          !input.specificDate);
      if (!sameDay) continue;

      if (rangesOverlap(startMins, endMins, timeToMinutes(rule.startTime), timeToMinutes(rule.endTime))) {
        throw new PortalConflictError(
          `This availability window overlaps an existing rule (${normalizeHhMm(rule.startTime)}–${normalizeHhMm(rule.endTime)}).`,
        );
      }
    }
  }

  const [created] = await db
    .insert(businessAvailability)
    .values({
      businessId: business.id,
      serviceId: input.serviceId ?? null,
      staffId: input.staffId ?? null,
      dayOfWeek: input.specificDate ? null : input.dayOfWeek ?? null,
      specificDate: input.specificDate ?? null,
      startTime: normalizeHhMm(input.startTime),
      endTime: normalizeHhMm(input.endTime),
      slotDurationMinutes: Math.max(15, Math.min(240, input.slotDurationMinutes ?? 60)),
      maxConcurrentBookings: Math.max(1, Math.min(20, input.maxConcurrentBookings ?? 1)),
      timezone,
      isAvailable: isAvail,
      blockReason: isAvail ? null : input.blockReason?.trim() || 'Holiday / Unavailable',
    })
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'business_availability',
    entityId: created.id,
    action: isAvail ? 'availability_added' : 'holiday_block_added',
    summary: isAvail
      ? `Added availability window ${created.startTime}–${created.endTime}.`
      : `Marked ${created.specificDate ?? `weekday ${created.dayOfWeek}`} ${created.startTime}–${created.endTime} unavailable.`,
  });

  return created;
}

export async function deleteBusinessAvailabilityRule(
  decodedToken: DecodedIdToken,
  ruleId: string,
) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const rows = await db
    .select()
    .from(businessAvailability)
    .where(and(eq(businessAvailability.id, ruleId), eq(businessAvailability.businessId, business.id)))
    .limit(1);

  if (!rows[0]) return false;

  await db.delete(businessAvailability).where(eq(businessAvailability.id, ruleId));
  return true;
}

export async function getAvailableBusinessSlotsForDate(params: {
  businessId: string;
  serviceId: string;
  date: string;
  staffId?: string | null;
}) {
  const [bizRows, svcRows] = await Promise.all([
    db.select().from(businesses).where(eq(businesses.id, params.businessId)).limit(1),
    db
      .select()
      .from(services)
      .where(and(eq(services.id, params.serviceId), eq(services.businessId, params.businessId)))
      .limit(1),
  ]);

  const biz = bizRows[0];
  const svc = svcRows[0];

  if (
    !biz ||
    biz.verificationStatus !== 'verified' ||
    biz.isSuspended ||
    biz.reverificationRequired
  ) {
    throw new PortalNotFoundError('Verified business not found.');
  }
  if (!svc || !svc.isActive || svc.isArchived) {
    throw new PortalNotFoundError('Published service not found.');
  }

  const weekday = getIsoWeekdayFromDateStr(params.date);
  const [availRows, dayBookings] = await Promise.all([
    db
      .select()
      .from(businessAvailability)
      .where(eq(businessAvailability.businessId, biz.id)),
    db
      .select()
      .from(bookings)
      .where(and(eq(bookings.businessId, biz.id), eq(bookings.bookingDate, params.date))),
  ]);

  const activeBookings = dayBookings.filter((b) => ACTIVE_BOOKING_STATUSES.has(b.status));

  // Matching rules for this date (specificDate rules OR recurring dayOfWeek rules)
  const matchingRules = availRows.filter((r) => {
    const matchesDay =
      r.specificDate === params.date || (r.specificDate === null && r.dayOfWeek === weekday);
    if (!matchesDay) return false;
    if (r.serviceId && r.serviceId !== svc.id) return false;
    if (params.staffId && r.staffId && r.staffId !== params.staffId) return false;
    return true;
  });

  // Negative/holiday blocks apply across business or specific service/staff
  const blockWindows = matchingRules.filter((r) => !r.isAvailable);

  // Positive open rules: prioritize service-specific rules if defined, otherwise general business rules
  let openRules = matchingRules.filter((r) => r.isAvailable && r.serviceId === svc.id);
  if (openRules.length === 0) {
    openRules = matchingRules.filter((r) => r.isAvailable && !r.serviceId);
  }

  // If no explicit availability rules configured yet, fallback to business operatingHours for that weekday
  const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const dayKey = weekdayNames[weekday];
  const opHour = biz.operatingHours?.[dayKey];

  const candidateWindows: Array<{
    startMins: number;
    endMins: number;
    slotStep: number;
    capacity: number;
    timezone: string;
  }> = [];

  if (openRules.length > 0) {
    for (const rule of openRules) {
      candidateWindows.push({
        startMins: timeToMinutes(rule.startTime),
        endMins: timeToMinutes(rule.endTime),
        slotStep: Math.max(15, svc.durationMinutes || rule.slotDurationMinutes),
        capacity: Math.max(1, rule.maxConcurrentBookings),
        timezone: rule.timezone || biz.timezone || 'Asia/Kolkata',
      });
    }
  } else if (opHour && !opHour.closed) {
    candidateWindows.push({
      startMins: timeToMinutes(opHour.open),
      endMins: timeToMinutes(opHour.close),
      slotStep: Math.max(15, svc.durationMinutes || 60),
      capacity: 1,
      timezone: biz.timezone || 'Asia/Kolkata',
    });
  }

  const duration = Math.max(15, svc.durationMinutes || 60);
  const slotMap = new Map<
    string,
    {
      startTime: string;
      endTime: string;
      available: boolean;
      remainingSpots: number;
      timezone: string;
    }
  >();

  for (const win of candidateWindows) {
    for (let cursor = win.startMins; cursor + duration <= win.endMins; cursor += win.slotStep) {
      const slotEnd = cursor + duration;
      const startTime = minutesToHhMm(cursor);
      const endTime = minutesToHhMm(slotEnd);

      const blocked = blockWindows.some((blk) =>
        rangesOverlap(cursor, slotEnd, timeToMinutes(blk.startTime), timeToMinutes(blk.endTime)),
      );
      if (blocked) continue;

      const overlappingCount = activeBookings.filter((b) => {
        if (!b.startTime || !b.endTime) return false;
        if (params.staffId && b.staffId && b.staffId !== params.staffId) return false;
        if (!params.staffId && b.serviceId !== svc.id) return false;
        return rangesOverlap(cursor, slotEnd, timeToMinutes(b.startTime), timeToMinutes(b.endTime));
      }).length;

      const remaining = Math.max(0, win.capacity - overlappingCount);
      if (!slotMap.has(startTime)) {
        slotMap.set(startTime, {
          startTime,
          endTime,
          available: remaining > 0,
          remainingSpots: remaining,
          timezone: win.timezone,
        });
      }
    }
  }

  const slots = Array.from(slotMap.values()).sort((a, b) =>
    a.startTime.localeCompare(b.startTime),
  );

  return {
    date: params.date,
    timezone: biz.timezone || 'Asia/Kolkata',
    blockedReason:
      slots.length === 0 && blockWindows.length > 0
        ? blockWindows[0]?.blockReason || 'Business marked unavailable for this date.'
        : null,
    slots,
  };
}

// ============================================================================
// CONCURRENCY-SAFE MARKETPLACE BOOKINGS
// ============================================================================

async function ensureOwnerUserForBooking(decodedToken: DecodedIdToken) {
  const existing = await getUserByFirebaseUid(decodedToken.uid);
  if (existing) {
    if (existing.accountStatus === 'suspended') {
      throw new PortalAuthorizationError('Your account has been suspended. Please contact support.');
    }
    if (existing.role !== 'pet_owner' && existing.role !== 'admin') {
      throw new PortalAuthorizationError('Only Pet Owner accounts can book marketplace services.');
    }
    return existing;
  }

  const synced = await syncAuthenticatedUser({
    firebaseUid: decodedToken.uid,
    email: decodedToken.email ?? `${decodedToken.uid}@petoo.local`,
    emailVerified: Boolean(decodedToken.email_verified),
    fullName: (decodedToken.name as string | undefined) || undefined,
    avatarUrl: decodedToken.picture,
    requestedRole: 'pet_owner',
  });
  if (!synced?.user) {
    throw new PortalAuthorizationError('Unable to resolve user account.');
  }
  return synced.user;
}

export async function createBusinessBooking(
  decodedToken: DecodedIdToken,
  input: {
    businessId: string;
    serviceId: string;
    petId: string;
    bookingDate: string;
    startTime: string;
    staffId?: string | null;
    timezone?: string;
    serviceLocation?: string | null;
    ownerNotes?: string | null;
  },
) {
  const ownerUser = await ensureOwnerUserForBooking(decodedToken);

  if (input.bookingDate < getTodayUtcDateStr()) {
    throw new PortalValidationError('Cannot book a past date.');
  }

  const petRows = await db
    .select()
    .from(pets)
    .where(and(eq(pets.id, input.petId), eq(pets.ownerFirebaseUid, ownerUser.firebaseUid)))
    .limit(1);
  const pet = petRows[0];
  if (!pet) {
    throw new PortalNotFoundError('Selected pet was not found in your account.');
  }

  const normalizedStart = normalizeHhMm(input.startTime);

  return withBusinessDateLock(input.businessId, input.bookingDate, async (tx) => {
    const [bizRows, svcRows] = await Promise.all([
      tx.select().from(businesses).where(eq(businesses.id, input.businessId)).limit(1),
      tx
        .select()
        .from(services)
        .where(and(eq(services.id, input.serviceId), eq(services.businessId, input.businessId)))
        .limit(1),
    ]);

    const biz = bizRows[0];
    if (
      !biz ||
      biz.verificationStatus !== 'verified' ||
      biz.isSuspended ||
      biz.reverificationRequired
    ) {
      throw new PortalAuthorizationError(
        'This business is not verified or is currently unavailable for bookings.',
      );
    }

    const svc = svcRows[0];
    if (!svc || !svc.isActive || svc.isArchived) {
      throw new PortalValidationError('This service is not currently published for booking.');
    }

    // Species check when service specifies supported species
    if (svc.supportedSpeciesSlugs && svc.supportedSpeciesSlugs.length > 0) {
      const petTokens = `${pet.category} ${pet.species}`.toLowerCase();
      const supported = svc.supportedSpeciesSlugs.some((sp) => {
        const lower = sp.toLowerCase();
        return (
          petTokens.includes(lower) ||
          lower.includes(pet.category.toLowerCase()) ||
          lower.includes(pet.species.toLowerCase())
        );
      });
      if (!supported) {
        throw new PortalValidationError(
          `"${svc.name}" does not support ${pet.species || pet.category}.`,
        );
      }
    }

    if (input.staffId) {
      const stRows = await tx
        .select()
        .from(businessStaff)
        .where(
          and(
            eq(businessStaff.id, input.staffId),
            eq(businessStaff.businessId, biz.id),
            eq(businessStaff.isActive, true),
          ),
        )
        .limit(1);
      if (!stRows[0]) {
        throw new PortalValidationError('Selected staff member is not active at this business.');
      }
    }

    // Validate slot availability & capacity inside the transaction lock
    const startMins = timeToMinutes(normalizedStart);
    const duration = Math.max(15, svc.durationMinutes || 60);
    const endMins = startMins + duration;
    const endTime = minutesToHhMm(endMins);

    const weekday = getIsoWeekdayFromDateStr(input.bookingDate);
    const [availRows, dayBookings] = await Promise.all([
      tx
        .select()
        .from(businessAvailability)
        .where(eq(businessAvailability.businessId, biz.id)),
      tx
        .select()
        .from(bookings)
        .where(and(eq(bookings.businessId, biz.id), eq(bookings.bookingDate, input.bookingDate))),
    ]);

    const matchingRules = availRows.filter((r) => {
      const matchesDay =
        r.specificDate === input.bookingDate ||
        (r.specificDate === null && r.dayOfWeek === weekday);
      if (!matchesDay) return false;
      if (r.serviceId && r.serviceId !== svc.id) return false;
      if (input.staffId && r.staffId && r.staffId !== input.staffId) return false;
      return true;
    });

    const blocked = matchingRules
      .filter((r) => !r.isAvailable)
      .some((blk) =>
        rangesOverlap(startMins, endMins, timeToMinutes(blk.startTime), timeToMinutes(blk.endTime)),
      );
    if (blocked) {
      throw new PortalConflictError(
        'Selected time slot falls on an unavailable / holiday block.',
      );
    }

    let openRules = matchingRules.filter((r) => r.isAvailable && r.serviceId === svc.id);
    if (openRules.length === 0) {
      openRules = matchingRules.filter((r) => r.isAvailable && !r.serviceId);
    }

    let capacity = 1;
    let withinHours = false;
    if (openRules.length > 0) {
      for (const rule of openRules) {
        if (
          startMins >= timeToMinutes(rule.startTime) &&
          endMins <= timeToMinutes(rule.endTime)
        ) {
          withinHours = true;
          capacity = Math.max(capacity, rule.maxConcurrentBookings);
        }
      }
    } else {
      const weekdayNames = [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
      ];
      const opHour = biz.operatingHours?.[weekdayNames[weekday]];
      if (
        opHour &&
        !opHour.closed &&
        startMins >= timeToMinutes(opHour.open) &&
        endMins <= timeToMinutes(opHour.close)
      ) {
        withinHours = true;
      }
    }

    if (!withinHours) {
      throw new PortalValidationError(
        'Requested booking time is outside the business operating hours / availability.',
      );
    }

    const activeDayBookings = dayBookings.filter((b) => ACTIVE_BOOKING_STATUSES.has(b.status));

    // Check overlapping bookings for the same service (or assigned staff)
    const overlapping = activeDayBookings.filter((b) => {
      if (!b.startTime || !b.endTime) return false;
      const timeOverlap = rangesOverlap(
        startMins,
        endMins,
        timeToMinutes(b.startTime),
        timeToMinutes(b.endTime),
      );
      if (!timeOverlap) return false;
      if (input.staffId && b.staffId === input.staffId) return true;
      return b.serviceId === svc.id;
    });

    if (overlapping.length >= capacity) {
      throw new PortalConflictError(
        'This time slot is already booked. Please choose another available time.',
      );
    }

    const tz = input.timezone?.trim() || biz.timezone || 'Asia/Kolkata';
    if (!validateTimezone(tz)) {
      throw new PortalValidationError('Invalid timezone.');
    }

    const [created] = await tx
      .insert(bookings)
      .values({
        serviceId: svc.id,
        businessId: biz.id,
        customerId: ownerUser.id,
        petId: pet.id,
        staffId: input.staffId ?? null,
        customerFirebaseUid: ownerUser.firebaseUid,
        businessFirebaseUid: biz.firebaseUid ?? null,
        bookingDate: input.bookingDate,
        startTime: normalizedStart,
        endTime,
        timezone: tz,
        scheduledAt: buildUtcScheduledAt(input.bookingDate, normalizedStart),
        status: 'pending',
        totalPriceCents: svc.priceCents,
        currency: svc.currency || 'INR',
        paymentStatus: 'unpaid',
        serviceLocation: input.serviceLocation?.trim() || svc.serviceLocation || 'In-Store / Studio',
        ownerNotes: input.ownerNotes?.trim() || null,
        notes: input.ownerNotes?.trim() || null,
      })
      .returning();

    // Upsert business customer CRM record
    await tx
      .insert(businessCustomers)
      .values({
        businessId: biz.id,
        customerUserId: ownerUser.id,
        customerFirebaseUid: ownerUser.firebaseUid,
        lastBookingAt: created.scheduledAt,
      })
      .onConflictDoUpdate({
        target: [businessCustomers.businessId, businessCustomers.customerFirebaseUid],
        set: { lastBookingAt: created.scheduledAt, updatedAt: new Date() },
      });

    await appendBusinessAuditLog({
      actorFirebaseUid: ownerUser.firebaseUid,
      actorRole: ownerUser.role,
      businessId: biz.id,
      entityType: 'booking',
      entityId: created.id,
      action: 'booking_requested',
      summary: `${ownerUser.fullName} requested "${svc.name}" for ${pet.name} on ${input.bookingDate} at ${normalizedStart}.`,
    });

    await createPortalNotification({
      userId: biz.ownerId,
      title: 'New Marketplace Booking Request',
      message: `${ownerUser.fullName} requested "${svc.name}" for ${pet.name} on ${input.bookingDate} at ${normalizedStart}.`,
      category: 'booking_request',
      actionUrl: '/dashboard/business',
    });

    await createPortalNotification({
      userId: ownerUser.id,
      title: 'Booking Request Submitted',
      message: `Your request for "${svc.name}" at ${biz.name} on ${input.bookingDate} at ${normalizedStart} is awaiting confirmation.`,
      category: 'booking_request',
      actionUrl: '/dashboard/owner/services',
    });

    return created;
  });
}

export async function listOwnerBusinessBookings(decodedToken: DecodedIdToken) {
  const ownerUser = await ensureOwnerUserForBooking(decodedToken);

  const [myBookings, allBusinesses, allServices, allPets, allStaff, myReviews] = await Promise.all([
    db
      .select()
      .from(bookings)
      .where(eq(bookings.customerId, ownerUser.id))
      .orderBy(desc(bookings.scheduledAt)),
    db.select().from(businesses),
    db.select().from(services),
    db.select().from(pets).where(eq(pets.ownerFirebaseUid, ownerUser.firebaseUid)),
    db.select().from(businessStaff),
    db.select().from(reviews).where(eq(reviews.authorId, ownerUser.id)),
  ]);

  const bizMap = new Map(allBusinesses.map((b) => [b.id, b]));
  const svcMap = new Map(allServices.map((s) => [s.id, s]));
  const petMap = new Map(allPets.map((p) => [p.id, p]));
  const staffMap = new Map(allStaff.map((st) => [st.id, st]));
  const reviewedBookingIds = new Set(myReviews.map((r) => r.bookingId).filter(Boolean));

  return Promise.all(
    myBookings.map(async (b) => {
      const biz = bizMap.get(b.businessId);
      const svc = svcMap.get(b.serviceId);
      const pet = b.petId ? petMap.get(b.petId) : undefined;
      const st = b.staffId ? staffMap.get(b.staffId) : undefined;
      const attachments = await Promise.all(
        (b.attachmentPaths ?? []).map(async (att) => ({
          ...att,
          signedUrl: await createSignedMediaUrl(att.storagePath).catch(() => null),
        })),
      );
      return {
        ...b,
        businessName: biz?.name ?? 'Business',
        businessCity: biz?.city ?? null,
        serviceName: svc?.name ?? 'Service',
        serviceCategory: svc?.category ?? null,
        bookingPolicy: svc?.bookingPolicy ?? null,
        petName: pet?.name ?? null,
        petSpecies: pet?.species ?? null,
        staffName: st?.fullName ?? null,
        hasReview: reviewedBookingIds.has(b.id),
        attachments,
      };
    }),
  );
}

export async function ownerUpdateBusinessBooking(
  decodedToken: DecodedIdToken,
  bookingId: string,
  input: {
    action: 'cancel' | 'reschedule';
    reason?: string | null;
    bookingDate?: string;
    startTime?: string;
  },
) {
  const ownerUser = await ensureOwnerUserForBooking(decodedToken);

  const existingRows = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.id, bookingId), eq(bookings.customerId, ownerUser.id)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new PortalNotFoundError('Booking not found.');
  }

  if (
    existing.status === 'completed' ||
    existing.status === 'cancelled' ||
    existing.status === 'rejected'
  ) {
    throw new PortalValidationError(`Cannot modify a booking that is already ${existing.status}.`);
  }

  const [bizRows, svcRows] = await Promise.all([
    db.select().from(businesses).where(eq(businesses.id, existing.businessId)).limit(1),
    db.select().from(services).where(eq(services.id, existing.serviceId)).limit(1),
  ]);
  const biz = bizRows[0];
  const svc = svcRows[0];

  if (input.action === 'cancel') {
    const [updated] = await db
      .update(bookings)
      .set({
        status: 'cancelled',
        cancellationReason: input.reason?.trim() || 'Cancelled by pet owner',
        cancelledBy: 'owner',
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, existing.id))
      .returning();

    if (biz) {
      await createPortalNotification({
        userId: biz.ownerId,
        title: 'Booking Cancelled by Customer',
        message: `${ownerUser.fullName} cancelled their "${svc?.name ?? 'service'}" booking on ${existing.bookingDate ?? ''}.`,
        category: 'booking_update',
        actionUrl: '/dashboard/business',
      });
    }

    await appendBusinessAuditLog({
      actorFirebaseUid: ownerUser.firebaseUid,
      actorRole: ownerUser.role,
      businessId: existing.businessId,
      entityType: 'booking',
      entityId: existing.id,
      action: 'booking_cancelled_by_owner',
      summary: `Customer cancelled booking ${existing.id}.`,
    });

    return updated;
  }

  if (!input.bookingDate || !input.startTime) {
    throw new PortalValidationError('New date and start time are required to reschedule.');
  }
  if (input.bookingDate < getTodayUtcDateStr()) {
    throw new PortalValidationError('Cannot reschedule to a past date.');
  }

  const normalizedStart = normalizeHhMm(input.startTime);

  return withBusinessDateLock(existing.businessId, input.bookingDate, async (tx) => {
    const duration = Math.max(15, svc?.durationMinutes ?? 60);
    const startMins = timeToMinutes(normalizedStart);
    const endMins = startMins + duration;
    const endTime = minutesToHhMm(endMins);

    const dayBookings = await tx
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.businessId, existing.businessId),
          eq(bookings.bookingDate, input.bookingDate!),
          ne(bookings.id, existing.id),
        ),
      );

    const conflict = dayBookings.some(
      (b) =>
        ACTIVE_BOOKING_STATUSES.has(b.status) &&
        b.serviceId === existing.serviceId &&
        b.startTime &&
        b.endTime &&
        rangesOverlap(startMins, endMins, timeToMinutes(b.startTime), timeToMinutes(b.endTime)),
    );
    if (conflict) {
      throw new PortalConflictError('The requested new time slot is already booked.');
    }

    const [updated] = await tx
      .update(bookings)
      .set({
        bookingDate: input.bookingDate!,
        startTime: normalizedStart,
        endTime,
        scheduledAt: buildUtcScheduledAt(input.bookingDate!, normalizedStart),
        status: 'rescheduled',
        rescheduleReason: input.reason?.trim() || 'Rescheduled by customer',
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, existing.id))
      .returning();

    if (biz) {
      await createPortalNotification({
        userId: biz.ownerId,
        title: 'Booking Reschedule Requested',
        message: `${ownerUser.fullName} rescheduled "${svc?.name ?? 'service'}" to ${input.bookingDate} at ${normalizedStart}.`,
        category: 'booking_update',
        actionUrl: '/dashboard/business',
      });
    }

    return updated;
  });
}

export async function listBusinessBookings(
  decodedToken: DecodedIdToken,
  statusFilter?: string,
) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const [bizBookings, bizServices, bizStaff, allUsers, allPets] = await Promise.all([
    db
      .select()
      .from(bookings)
      .where(eq(bookings.businessId, business.id))
      .orderBy(desc(bookings.scheduledAt)),
    db.select().from(services).where(eq(services.businessId, business.id)),
    db.select().from(businessStaff).where(eq(businessStaff.businessId, business.id)),
    db.select().from(users),
    db.select().from(pets),
  ]);

  const serviceMap = new Map(bizServices.map((s) => [s.id, s]));
  const staffMap = new Map(bizStaff.map((st) => [st.id, st]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const petMap = new Map(allPets.map((p) => [p.id, p]));

  const filtered =
    statusFilter && statusFilter !== 'all'
      ? bizBookings.filter((b) => b.status === statusFilter)
      : bizBookings;

  return Promise.all(
    filtered.map(async (b) => {
      const cust = userMap.get(b.customerId);
      const pet = b.petId ? petMap.get(b.petId) : undefined;
      const svc = serviceMap.get(b.serviceId);
      const st = b.staffId ? staffMap.get(b.staffId) : undefined;
      const attachments = await Promise.all(
        (b.attachmentPaths ?? []).map(async (att) => ({
          ...att,
          signedUrl: await createSignedMediaUrl(att.storagePath).catch(() => null),
        })),
      );
      return {
        ...b,
        customerFirebaseUid: cust?.firebaseUid ?? b.customerFirebaseUid ?? null,
        serviceName: svc?.name ?? 'Service',
        serviceCategory: svc?.category ?? null,
        durationMinutes: svc?.durationMinutes ?? 60,
        customerName: cust?.fullName ?? 'Pet Owner',
        customerEmail: cust?.email ?? null,
        customerPhone: cust?.phone ?? null,
        pet: pet
          ? {
              id: pet.id,
              name: pet.name,
              category: pet.category,
              species: pet.species,
              breed: pet.breed,
              allergies: pet.allergies,
              specialCareRequirements: pet.specialCareRequirements,
            }
          : null,
        staffName: st?.fullName ?? null,
        attachments,
      };
    }),
  );
}

export async function businessUpdateBooking(
  decodedToken: DecodedIdToken,
  bookingId: string,
  input: {
    action: 'confirm' | 'reject' | 'reschedule' | 'complete' | 'cancel' | 'assign_staff';
    staffId?: string | null;
    rejectionReason?: string | null;
    cancellationReason?: string | null;
    rescheduleReason?: string | null;
    businessNotes?: string | null;
    bookingDate?: string;
    startTime?: string;
  },
) {
  const { user, business, memberRole } = await requireBusinessMemberAccess(decodedToken, {
    requireVerified: true,
    allowedStaffRoles: ['business_owner', 'business_manager', 'service_staff'],
  });

  if (
    input.action === 'assign_staff' &&
    memberRole !== 'business_owner' &&
    memberRole !== 'business_manager'
  ) {
    throw new PortalAuthorizationError(
      'Only business owners or managers can assign or reassign staff members.',
    );
  }

  const existingRows = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.id, bookingId), eq(bookings.businessId, business.id)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new PortalNotFoundError('Booking not found for your business.');
  }

  const targetDate = input.bookingDate || existing.bookingDate || getTodayUtcDateStr();

  return withBusinessDateLock(business.id, targetDate, async (tx) => {
    const svcRows = await tx
      .select()
      .from(services)
      .where(eq(services.id, existing.serviceId))
      .limit(1);
    const svc = svcRows[0];

    if (input.staffId) {
      const stRows = await tx
        .select()
        .from(businessStaff)
        .where(
          and(
            eq(businessStaff.id, input.staffId),
            eq(businessStaff.businessId, business.id),
            eq(businessStaff.isActive, true),
          ),
        )
        .limit(1);
      if (!stRows[0]) {
        throw new PortalValidationError('Assigned staff member is invalid or inactive.');
      }
    }

    if (input.action === 'assign_staff') {
      if (input.staffId && existing.bookingDate && existing.startTime && existing.endTime) {
        const sameDay = await tx
          .select()
          .from(bookings)
          .where(
            and(
              eq(bookings.businessId, business.id),
              eq(bookings.bookingDate, existing.bookingDate),
              ne(bookings.id, existing.id),
            ),
          );
        const startM = timeToMinutes(existing.startTime);
        const endM = timeToMinutes(existing.endTime);
        const staffBusy = sameDay.some(
          (b) =>
            ACTIVE_BOOKING_STATUSES.has(b.status) &&
            b.staffId === input.staffId &&
            b.startTime &&
            b.endTime &&
            rangesOverlap(startM, endM, timeToMinutes(b.startTime), timeToMinutes(b.endTime)),
        );
        if (staffBusy) {
          throw new PortalConflictError('Selected staff member is already booked at that time.');
        }
      }

      const [updated] = await tx
        .update(bookings)
        .set({
          staffId: input.staffId ?? null,
          ...(input.businessNotes !== undefined
            ? { businessNotes: input.businessNotes?.trim() || null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, existing.id))
        .returning();
      return updated;
    }

    if (input.action === 'reject') {
      const reason = input.rejectionReason?.trim();
      if (!reason) {
        throw new PortalValidationError('Please provide a reason for rejecting this booking.');
      }
      const [updated] = await tx
        .update(bookings)
        .set({
          status: 'rejected',
          rejectionReason: reason,
          ...(input.businessNotes !== undefined
            ? { businessNotes: input.businessNotes?.trim() || null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, existing.id))
        .returning();

      await createPortalNotification({
        userId: existing.customerId,
        title: 'Booking Request Declined',
        message: `${business.name} declined your "${svc?.name ?? 'service'}" request: ${reason}`,
        category: 'booking_update',
        actionUrl: '/dashboard/owner/services',
      });
      return updated;
    }

    if (input.action === 'cancel') {
      const reason = input.cancellationReason?.trim() || 'Cancelled by business';
      const [updated] = await tx
        .update(bookings)
        .set({
          status: 'cancelled',
          cancellationReason: reason,
          cancelledBy: 'business',
          ...(input.businessNotes !== undefined
            ? { businessNotes: input.businessNotes?.trim() || null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, existing.id))
        .returning();

      await createPortalNotification({
        userId: existing.customerId,
        title: 'Booking Cancelled by Business',
        message: `${business.name} cancelled "${svc?.name ?? 'service'}": ${reason}`,
        category: 'booking_update',
        actionUrl: '/dashboard/owner/services',
      });
      return updated;
    }

    if (input.action === 'complete') {
      if (existing.status === 'cancelled' || existing.status === 'rejected') {
        throw new PortalValidationError(
          `Cannot mark a ${existing.status} booking as completed.`,
        );
      }
      const [updated] = await tx
        .update(bookings)
        .set({
          status: 'completed',
          ...(input.staffId !== undefined ? { staffId: input.staffId ?? null } : {}),
          ...(input.businessNotes !== undefined
            ? { businessNotes: input.businessNotes?.trim() || null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, existing.id))
        .returning();

      await createPortalNotification({
        userId: existing.customerId,
        title: 'Service Completed — Leave a Review',
        message: `Your "${svc?.name ?? 'service'}" appointment at ${business.name} is complete. Share your feedback!`,
        category: 'booking_completed',
        actionUrl: '/dashboard/owner/services',
      });
      return updated;
    }

    if (input.action === 'reschedule') {
      if (!input.bookingDate || !input.startTime) {
        throw new PortalValidationError('New date and start time are required to reschedule.');
      }
      const normalizedStart = normalizeHhMm(input.startTime);
      const duration = Math.max(15, svc?.durationMinutes ?? 60);
      const startM = timeToMinutes(normalizedStart);
      const endM = startM + duration;
      const endTime = minutesToHhMm(endM);

      const sameDay = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.businessId, business.id),
            eq(bookings.bookingDate, input.bookingDate),
            ne(bookings.id, existing.id),
          ),
        );

      const conflict = sameDay.some(
        (b) =>
          ACTIVE_BOOKING_STATUSES.has(b.status) &&
          b.serviceId === existing.serviceId &&
          b.startTime &&
          b.endTime &&
          rangesOverlap(startM, endM, timeToMinutes(b.startTime), timeToMinutes(b.endTime)),
      );
      if (conflict) {
        throw new PortalConflictError('Cannot reschedule into an already booked time slot.');
      }

      const [updated] = await tx
        .update(bookings)
        .set({
          bookingDate: input.bookingDate,
          startTime: normalizedStart,
          endTime,
          scheduledAt: buildUtcScheduledAt(input.bookingDate, normalizedStart),
          status: 'rescheduled',
          rescheduleReason: input.rescheduleReason?.trim() || 'Rescheduled by business',
          ...(input.staffId !== undefined ? { staffId: input.staffId ?? null } : {}),
          ...(input.businessNotes !== undefined
            ? { businessNotes: input.businessNotes?.trim() || null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, existing.id))
        .returning();

      await createPortalNotification({
        userId: existing.customerId,
        title: 'Booking Rescheduled',
        message: `${business.name} rescheduled "${svc?.name ?? 'service'}" to ${input.bookingDate} at ${normalizedStart}.`,
        category: 'booking_update',
        actionUrl: '/dashboard/owner/services',
      });
      return updated;
    }

    // confirm
    if (existing.status === 'cancelled' || existing.status === 'rejected') {
      throw new PortalValidationError(`Cannot confirm a ${existing.status} booking.`);
    }

    const [updated] = await tx
      .update(bookings)
      .set({
        status: 'confirmed',
        ...(input.staffId !== undefined ? { staffId: input.staffId ?? null } : {}),
        ...(input.businessNotes !== undefined
          ? { businessNotes: input.businessNotes?.trim() || null }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, existing.id))
      .returning();

    await appendBusinessAuditLog({
      actorFirebaseUid: user.firebaseUid,
      actorRole: user.role,
      businessId: business.id,
      entityType: 'booking',
      entityId: existing.id,
      action: 'booking_confirmed',
      summary: `Confirmed booking ${existing.id} for "${svc?.name ?? 'service'}".`,
    });

    await createPortalNotification({
      userId: existing.customerId,
      title: 'Booking Confirmed!',
      message: `${business.name} confirmed "${svc?.name ?? 'service'}" for ${existing.bookingDate ?? ''} at ${existing.startTime ?? ''}.`,
      category: 'booking_confirmed',
      actionUrl: '/dashboard/owner/services',
    });

    return updated;
  });
}

export async function addBusinessBookingAttachment(
  decodedToken: DecodedIdToken,
  bookingId: string,
  attachment: {
    name: string;
    storagePath: string;
    mimeType: string;
    byteSize: number;
  },
) {
  const user = await ensureBusinessMemberUser(decodedToken);
  const rows = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  const booking = rows[0];
  if (!booking) {
    throw new PortalNotFoundError('Booking not found.');
  }

  let authorized = booking.customerId === user.id || booking.customerFirebaseUid === user.firebaseUid;
  if (!authorized) {
    try {
      await requireBusinessMemberAccess(decodedToken, { targetBusinessId: booking.businessId });
      authorized = true;
    } catch {
      authorized = false;
    }
  }
  if (!authorized) {
    throw new PortalAuthorizationError('You cannot attach files to this booking.');
  }

  const next = [...(booking.attachmentPaths ?? []), attachment].slice(-8);
  const [updated] = await db
    .update(bookings)
    .set({ attachmentPaths: next, updatedAt: new Date() })
    .where(eq(bookings.id, booking.id))
    .returning();

  return {
    ...updated,
    signedUrl: await createSignedMediaUrl(attachment.storagePath).catch(() => null),
  };
}

// ============================================================================
// REVIEWS & RATINGS
// ============================================================================

export async function submitBusinessBookingReview(
  decodedToken: DecodedIdToken,
  input: {
    bookingId: string;
    rating: number;
    comment?: string | null;
  },
) {
  const ownerUser = await ensureOwnerUserForBooking(decodedToken);

  if (input.rating < 1 || input.rating > 5 || !Number.isInteger(input.rating)) {
    throw new PortalValidationError('Rating must be a whole number from 1 to 5.');
  }

  const bookingRows = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.id, input.bookingId), eq(bookings.customerId, ownerUser.id)))
    .limit(1);
  const booking = bookingRows[0];
  if (!booking) {
    throw new PortalNotFoundError('Booking not found.');
  }

  if (booking.status !== 'completed') {
    throw new PortalValidationError('You can only submit a review after the booking is completed.');
  }

  const existing = await db
    .select()
    .from(reviews)
    .where(eq(reviews.bookingId, booking.id))
    .limit(1);
  if (existing[0]) {
    throw new PortalConflictError('You have already submitted a review for this booking.');
  }

  const [created] = await db
    .insert(reviews)
    .values({
      authorId: ownerUser.id,
      authorFirebaseUid: ownerUser.firebaseUid,
      businessId: booking.businessId,
      bookingId: booking.id,
      serviceId: booking.serviceId,
      petId: booking.petId,
      rating: input.rating,
      comment: input.comment?.trim() || null,
      moderationStatus: 'published',
    })
    .returning();

  const bizRows = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, booking.businessId))
    .limit(1);
  if (bizRows[0]) {
    await createPortalNotification({
      userId: bizRows[0].ownerId,
      title: `New ${input.rating}-Star Customer Review`,
      message: `${ownerUser.fullName} reviewed "${bizRows[0].name}"${created.comment ? `: "${created.comment.slice(0, 120)}"` : '.'}`,
      category: 'business_review',
      actionUrl: '/dashboard/business',
    });
  }

  return created;
}

export async function listBusinessOwnReviews(decodedToken: DecodedIdToken) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const [revRows, allUsers, bizServices] = await Promise.all([
    db
      .select()
      .from(reviews)
      .where(eq(reviews.businessId, business.id))
      .orderBy(desc(reviews.createdAt)),
    db.select().from(users),
    db.select().from(services).where(eq(services.businessId, business.id)),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const svcMap = new Map(bizServices.map((s) => [s.id, s]));

  return revRows.map((r) => ({
    ...r,
    authorName: userMap.get(r.authorId)?.fullName ?? 'Pet Owner',
    serviceName: r.serviceId ? svcMap.get(r.serviceId)?.name ?? null : null,
  }));
}

export async function respondToBusinessReview(
  decodedToken: DecodedIdToken,
  reviewId: string,
  responseText: string,
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const trimmed = responseText.trim();
  if (trimmed.length < 2) {
    throw new PortalValidationError('Reply cannot be empty.');
  }

  const rows = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.id, reviewId), eq(reviews.businessId, business.id)))
    .limit(1);
  if (!rows[0]) {
    throw new PortalNotFoundError('Review not found for your business.');
  }

  const [updated] = await db
    .update(reviews)
    .set({
      businessResponse: trimmed,
      businessRespondedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(reviews.id, reviewId))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'review',
    entityId: reviewId,
    action: 'review_replied',
    summary: `Business replied to review ${reviewId}.`,
  });

  return updated;
}

export async function reportBusinessReview(
  decodedToken: DecodedIdToken,
  reviewId: string,
  reason: string,
) {
  const user = await ensureBusinessMemberUser(decodedToken);
  const trimmed = reason.trim();
  if (trimmed.length < 5) {
    throw new PortalValidationError('Please describe why you are reporting this review.');
  }

  const rows = await db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
  const rev = rows[0];
  if (!rev || !rev.businessId) {
    throw new PortalNotFoundError('Review not found.');
  }

  const [updated] = await db
    .update(reviews)
    .set({
      moderationStatus: 'reported',
      reportReason: trimmed,
      reportedByUid: user.firebaseUid,
      updatedAt: new Date(),
    })
    .where(eq(reviews.id, reviewId))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: rev.businessId,
    entityType: 'review',
    entityId: rev.id,
    action: 'review_reported',
    summary: `Review ${rev.id} reported for moderation: ${trimmed}`,
  });

  return updated;
}

// ============================================================================
// CUSTOMER <-> BUSINESS SECURE MESSAGING
// ============================================================================

export async function listBusinessChatConversations(
  decodedToken: DecodedIdToken,
  perspective: 'owner' | 'business',
) {
  if (perspective === 'business') {
    const { business } = await requireBusinessMemberAccess(decodedToken, {
      allowCreateProfile: true,
    });
    const [convs, allUsers, allMsgs] = await Promise.all([
      db
        .select()
        .from(businessChatConversations)
        .where(eq(businessChatConversations.businessId, business.id))
        .orderBy(desc(businessChatConversations.lastMessageAt)),
      db.select().from(users),
      db.select().from(businessChatMessages),
    ]);
    const userByUid = new Map(allUsers.map((u) => [u.firebaseUid, u]));
    return convs.map((c) => {
      const cust = userByUid.get(c.ownerFirebaseUid);
      const msgs = allMsgs.filter((m) => m.conversationId === c.id);
      const unreadCount = msgs.filter(
        (m) => !m.isRead && m.senderFirebaseUid !== decodedToken.uid,
      ).length;
      const lastMsg = msgs.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )[0];
      return {
        ...c,
        counterpartName: cust?.fullName ?? 'Pet Owner',
        unreadCount,
        lastMessageText: lastMsg?.messageText ?? null,
      };
    });
  }

  await ensureOwnerUserForBooking(decodedToken);
  const [convs, allBusinesses, allMsgs] = await Promise.all([
    db
      .select()
      .from(businessChatConversations)
      .where(eq(businessChatConversations.ownerFirebaseUid, decodedToken.uid))
      .orderBy(desc(businessChatConversations.lastMessageAt)),
    db.select().from(businesses),
    db.select().from(businessChatMessages),
  ]);
  const bizMap = new Map(allBusinesses.map((b) => [b.id, b]));
  return convs.map((c) => {
    const biz = bizMap.get(c.businessId);
    const msgs = allMsgs.filter((m) => m.conversationId === c.id);
    const unreadCount = msgs.filter(
      (m) => !m.isRead && m.senderFirebaseUid !== decodedToken.uid,
    ).length;
    const lastMsg = msgs.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )[0];
    return {
      ...c,
      counterpartName: biz?.name ?? 'Pet Business',
      unreadCount,
      lastMessageText: lastMsg?.messageText ?? null,
    };
  });
}

export async function getOrCreateBusinessChatConversation(
  decodedToken: DecodedIdToken,
  input: {
    businessId?: string;
    ownerFirebaseUid?: string;
    petId?: string | null;
    bookingId?: string | null;
  },
) {
  let ownerFirebaseUid = decodedToken.uid;
  let businessId = input.businessId;

  if (input.ownerFirebaseUid && input.ownerFirebaseUid !== decodedToken.uid) {
    // Business initiating chat with a customer who has a booking
    const { business } = await requireBusinessMemberAccess(decodedToken, {
      targetBusinessId: input.businessId,
    });
    const targetCustomer = await getUserByFirebaseUid(input.ownerFirebaseUid);
    if (!targetCustomer) {
      throw new PortalNotFoundError('Target customer account not found.');
    }
    const bizBookings = await db
      .select()
      .from(bookings)
      .where(eq(bookings.businessId, business.id));
    const hasRelationship = bizBookings.some(
      (bk) =>
        bk.customerId === targetCustomer.id ||
        bk.customerFirebaseUid === targetCustomer.firebaseUid,
    );
    if (!hasRelationship) {
      throw new PortalAuthorizationError(
        'Businesses can only initiate messages with customers who have booked a service.',
      );
    }
    businessId = business.id;
    ownerFirebaseUid = targetCustomer.firebaseUid;
  } else {
    await ensureOwnerUserForBooking(decodedToken);
    if (!businessId) {
      throw new PortalValidationError('Business identifier is required.');
    }
  }

  const bizRows = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1);
  const biz = bizRows[0];
  if (!biz || biz.isSuspended || biz.verificationStatus !== 'verified') {
    throw new PortalNotFoundError('Verified business not found.');
  }

  const existing = await db
    .select()
    .from(businessChatConversations)
    .where(
      and(
        eq(businessChatConversations.ownerFirebaseUid, ownerFirebaseUid),
        eq(businessChatConversations.businessId, biz.id),
      ),
    )
    .limit(1);

  if (existing[0]) return existing[0];

  const [created] = await db
    .insert(businessChatConversations)
    .values({
      ownerFirebaseUid,
      businessId: biz.id,
      businessFirebaseUid: biz.firebaseUid || '',
      petId: input.petId ?? null,
      bookingId: input.bookingId ?? null,
    })
    .returning();

  return created;
}

async function authorizeBusinessConversationParticipant(
  decodedToken: DecodedIdToken,
  conversationId: string,
) {
  const rows = await db
    .select()
    .from(businessChatConversations)
    .where(eq(businessChatConversations.id, conversationId))
    .limit(1);
  const conv = rows[0];
  if (!conv) {
    throw new PortalNotFoundError('Conversation not found.');
  }

  if (conv.ownerFirebaseUid === decodedToken.uid) {
    return { conv, senderRole: 'pet_owner' as const };
  }

  try {
    await requireBusinessMemberAccess(decodedToken, {
      targetBusinessId: conv.businessId,
    });
    return { conv, senderRole: 'business' as const };
  } catch {
    throw new PortalAuthorizationError('You are not a participant in this conversation.');
  }
}

export async function getBusinessChatMessages(
  decodedToken: DecodedIdToken,
  conversationId: string,
) {
  await authorizeBusinessConversationParticipant(decodedToken, conversationId);
  return db
    .select()
    .from(businessChatMessages)
    .where(eq(businessChatMessages.conversationId, conversationId))
    .orderBy(businessChatMessages.createdAt);
}

export async function sendBusinessChatMessage(
  decodedToken: DecodedIdToken,
  conversationId: string,
  messageText: string,
) {
  const trimmed = messageText.trim();
  if (!trimmed) {
    throw new PortalValidationError('Message cannot be empty.');
  }

  const { conv, senderRole } = await authorizeBusinessConversationParticipant(
    decodedToken,
    conversationId,
  );

  const [msg] = await db
    .insert(businessChatMessages)
    .values({
      conversationId: conv.id,
      senderFirebaseUid: decodedToken.uid,
      senderRole,
      messageText: trimmed,
      isRead: false,
    })
    .returning();

  await db
    .update(businessChatConversations)
    .set({ lastMessageAt: new Date(), updatedAt: new Date() })
    .where(eq(businessChatConversations.id, conv.id));

  // Notify recipient
  if (senderRole === 'pet_owner') {
    const bizRows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, conv.businessId))
      .limit(1);
    if (bizRows[0]) {
      await createPortalNotification({
        userId: bizRows[0].ownerId,
        title: 'New Customer Message',
        message: trimmed.slice(0, 140),
        category: 'business_message',
        actionUrl: '/dashboard/business',
      });
    }
  } else {
    const ownerUser = await getUserByFirebaseUid(conv.ownerFirebaseUid);
    if (ownerUser) {
      await createPortalNotification({
        userId: ownerUser.id,
        title: 'New Message from Pet Business',
        message: trimmed.slice(0, 140),
        category: 'business_message',
        actionUrl: '/dashboard/owner/services',
      });
    }
  }

  return msg;
}

export async function markBusinessChatRead(
  decodedToken: DecodedIdToken,
  conversationId: string,
) {
  await authorizeBusinessConversationParticipant(decodedToken, conversationId);
  await db
    .update(businessChatMessages)
    .set({ isRead: true, readAt: new Date() })
    .where(
      and(
        eq(businessChatMessages.conversationId, conversationId),
        ne(businessChatMessages.senderFirebaseUid, decodedToken.uid),
      ),
    );
  return { read: true };
}
