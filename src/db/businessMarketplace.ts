import { and, desc, eq } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from './index.ts';
import {
  bookings,
  businessAuditLogs,
  businessAvailability,
  businessCategories,
  businessCustomers,
  businesses,
  businessStaff,
  businessVerificationDocuments,
  pets,
  reviews,
  services,
  users,
} from './schema.ts';
import { getUserByFirebaseUid, syncAuthenticatedUser } from './users.ts';
import { ensureDefaultBusinessCategories } from './seed.ts';
import { createSignedMediaUrl, deletePetMediaObject } from '../lib/storage.ts';
import { validateTimezone } from './care.ts';
import {
  geocodeAddressServer,
  isValidCoordinatePair,
} from '../lib/googleMapsServer.ts';
import {
  createPortalNotification,
  PortalAuthorizationError,
  PortalConflictError,
  PortalNotFoundError,
  PortalValidationError,
} from './vetPortal.ts';

export type BusinessVerificationStatus = 'pending' | 'verified' | 'rejected' | 'requires_info';
export type BusinessStaffRole = 'business_owner' | 'business_manager' | 'service_staff';

export interface OperatingHoursEntry {
  open: string;
  close: string;
  closed?: boolean;
}

export interface BusinessAccessResult {
  user: typeof users.$inferSelect;
  business: typeof businesses.$inferSelect;
  memberRole: BusinessStaffRole;
  staffRecord: typeof businessStaff.$inferSelect | null;
}

const DEFAULT_OPERATING_HOURS: Record<string, OperatingHoursEntry> = {
  monday: { open: '09:00', close: '19:00', closed: false },
  tuesday: { open: '09:00', close: '19:00', closed: false },
  wednesday: { open: '09:00', close: '19:00', closed: false },
  thursday: { open: '09:00', close: '19:00', closed: false },
  friday: { open: '09:00', close: '19:00', closed: false },
  saturday: { open: '09:00', close: '18:00', closed: false },
  sunday: { open: '10:00', close: '16:00', closed: true },
};

export const ALL_PET_SPECIES_OPTIONS = [
  'Dogs',
  'Cats',
  'Birds',
  'Fish & Aquatic',
  'Rabbits',
  'Hamsters & Small Mammals',
  'Reptiles',
  'Other Companion Animals',
];

async function safeSignedUrl(storagePath: string | null | undefined): Promise<string | null> {
  if (!storagePath) return null;
  try {
    return await createSignedMediaUrl(storagePath);
  } catch {
    return null;
  }
}

export async function appendBusinessAuditLog(params: {
  actorFirebaseUid: string;
  actorRole: string;
  businessId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
}) {
  try {
    await db.insert(businessAuditLogs).values({
      actorFirebaseUid: params.actorFirebaseUid,
      actorRole: params.actorRole,
      businessId: params.businessId ?? null,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      summary: params.summary.slice(0, 500),
    });
  } catch (err) {
    console.error('Non-fatal business audit log error:', err);
  }
}

async function notifyPlatformAdmins(params: {
  title: string;
  message: string;
  category: string;
  actionUrl?: string;
}) {
  try {
    const adminRows = await db.select().from(users).where(eq(users.role, 'admin'));
    await Promise.all(
      adminRows
        .filter((admin) => admin.accountStatus !== 'suspended')
        .map((admin) =>
          createPortalNotification({
            userId: admin.id,
            title: params.title,
            message: params.message,
            category: params.category,
            actionUrl: params.actionUrl ?? '/dashboard/admin',
          }),
        ),
    );
  } catch (err) {
    console.error('Non-fatal admin notification error:', err);
  }
}

export async function ensureBusinessMemberUser(
  decodedToken: DecodedIdToken,
  allowCreateAsBusinessOwner = false,
) {
  let user = await getUserByFirebaseUid(decodedToken.uid);
  if (!user && allowCreateAsBusinessOwner) {
    const synced = await syncAuthenticatedUser({
      firebaseUid: decodedToken.uid,
      email: decodedToken.email ?? `${decodedToken.uid}@petoo.local`,
      emailVerified: Boolean(decodedToken.email_verified),
      fullName: (decodedToken.name as string | undefined) || undefined,
      avatarUrl: decodedToken.picture,
      requestedRole: 'business_owner',
    });
    user = synced?.user ?? null;
  }

  if (!user) {
    throw new PortalAuthorizationError('Business account is not registered.');
  }
  if (user.accountStatus === 'suspended') {
    throw new PortalAuthorizationError('Your account has been suspended. Please contact support.');
  }
  return user;
}

export async function requireBusinessMemberAccess(
  decodedToken: DecodedIdToken,
  options?: {
    allowCreateProfile?: boolean;
    requireVerified?: boolean;
    requireActiveBusiness?: boolean;
    allowedStaffRoles?: BusinessStaffRole[];
    targetBusinessId?: string;
  },
): Promise<BusinessAccessResult> {
  const user = await ensureBusinessMemberUser(
    decodedToken,
    Boolean(options?.allowCreateProfile),
  );

  let business: typeof businesses.$inferSelect | null = null;
  let memberRole: BusinessStaffRole = 'business_owner';
  let staffRecord: typeof businessStaff.$inferSelect | null = null;

  if (options?.targetBusinessId) {
    const bizRows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, options.targetBusinessId))
      .limit(1);
    const candidate = bizRows[0] ?? null;
    if (!candidate) {
      throw new PortalNotFoundError('Business profile not found.');
    }

    if (
      candidate.ownerId === user.id ||
      candidate.firebaseUid === user.firebaseUid
    ) {
      business = candidate;
      memberRole = 'business_owner';
    } else {
      const staffRows = await db
        .select()
        .from(businessStaff)
        .where(
          and(
            eq(businessStaff.businessId, candidate.id),
            eq(businessStaff.staffFirebaseUid, user.firebaseUid),
            eq(businessStaff.isActive, true),
          ),
        )
        .limit(1);
      if (staffRows[0]) {
        business = candidate;
        staffRecord = staffRows[0];
        memberRole = (staffRows[0].role as BusinessStaffRole) || 'service_staff';
      }
    }
  } else {
    // Check if user owns a business directly
    const ownedRows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, user.id))
      .limit(1);

    if (ownedRows[0]) {
      business = ownedRows[0];
      memberRole = 'business_owner';
    } else if (user.role === 'business_owner' && options?.allowCreateProfile) {
      const inserted = await db
        .insert(businesses)
        .values({
          ownerId: user.id,
          firebaseUid: user.firebaseUid,
          name: `${user.fullName}'s Pet Care`,
          businessType: 'Pet grooming',
          email: user.email,
          operatingHours: DEFAULT_OPERATING_HOURS,
          supportedSpecies: ALL_PET_SPECIES_OPTIONS,
          verificationStatus: 'pending',
        })
        .returning();
      business = inserted[0] ?? null;
      memberRole = 'business_owner';
    } else {
      // Check active staff membership linked to this user's Firebase UID
      const staffRows = await db
        .select()
        .from(businessStaff)
        .where(
          and(
            eq(businessStaff.staffFirebaseUid, user.firebaseUid),
            eq(businessStaff.isActive, true),
          ),
        )
        .limit(1);
      if (staffRows[0]) {
        const bizRows = await db
          .select()
          .from(businesses)
          .where(eq(businesses.id, staffRows[0].businessId))
          .limit(1);
        if (bizRows[0]) {
          business = bizRows[0];
          staffRecord = staffRows[0];
          memberRole = (staffRows[0].role as BusinessStaffRole) || 'service_staff';
        }
      }
    }
  }

  if (!business) {
    throw new PortalAuthorizationError(
      'This workspace is restricted to registered business accounts or authorized business staff.',
    );
  }

  // Backfill firebaseUid if legacy row lacked it
  if (!business.firebaseUid && business.ownerId === user.id) {
    const patched = await db
      .update(businesses)
      .set({ firebaseUid: user.firebaseUid, updatedAt: new Date() })
      .where(eq(businesses.id, business.id))
      .returning();
    if (patched[0]) business = patched[0];
  }

  if (options?.requireActiveBusiness && business.isSuspended) {
    throw new PortalAuthorizationError(
      business.suspendedReason
        ? `This business listing is suspended: ${business.suspendedReason}`
        : 'This business listing is currently suspended. Contact PetOo support.',
    );
  }

  if (options?.requireVerified) {
    if (business.isSuspended) {
      throw new PortalAuthorizationError(
        'This business is currently suspended and cannot perform live marketplace actions.',
      );
    }
    if (business.verificationStatus !== 'verified' || business.reverificationRequired) {
      throw new PortalAuthorizationError(
        'Your business must be verified by an administrator before performing this marketplace action.',
      );
    }
  }

  if (options?.allowedStaffRoles && !options.allowedStaffRoles.includes(memberRole)) {
    throw new PortalAuthorizationError(
      `Your staff role (${memberRole.replace(/_/g, ' ')}) does not have permission for this action.`,
    );
  }

  return { user, business, memberRole, staffRecord };
}

async function hydrateBusinessRecord(business: typeof businesses.$inferSelect) {
  const [logoUrl, coverPhotoUrl, galleryUrls] = await Promise.all([
    safeSignedUrl(business.logoPath),
    safeSignedUrl(business.coverPhotoPath),
    Promise.all((business.galleryPaths ?? []).map((p) => safeSignedUrl(p))),
  ]);

  return {
    ...business,
    postalCode: business.postalCode ?? null,
    latitude: business.latitude ?? null,
    longitude: business.longitude ?? null,
    googlePlaceId: business.googlePlaceId ?? null,
    geocodedAt: business.geocodedAt ? business.geocodedAt.toISOString() : null,
    geocodeSource: business.geocodeSource ?? null,
    logoUrl,
    coverPhotoUrl,
    galleryUrls: galleryUrls.filter((u): u is string => Boolean(u)),
    operatingHours:
      business.operatingHours && Object.keys(business.operatingHours).length > 0
        ? business.operatingHours
        : DEFAULT_OPERATING_HOURS,
    supportedSpecies:
      Array.isArray(business.supportedSpecies) && business.supportedSpecies.length > 0
        ? business.supportedSpecies
        : ALL_PET_SPECIES_OPTIONS,
  };
}

async function hydrateServiceRecord(service: typeof services.$inferSelect) {
  const [primaryImageUrl, imageUrls] = await Promise.all([
    safeSignedUrl(service.primaryImagePath),
    Promise.all((service.imagePaths ?? []).map((p) => safeSignedUrl(p))),
  ]);

  return {
    ...service,
    primaryImageUrl,
    imageUrls: imageUrls.filter((u): u is string => Boolean(u)),
  };
}

export async function listMarketplaceCategories(includeInactive = false) {
  await ensureDefaultBusinessCategories();
  const rows = await db.select().from(businessCategories);
  const filtered = includeInactive ? rows : rows.filter((c) => c.isActive);
  return filtered.sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
}

export async function getBusinessPortalMe(decodedToken: DecodedIdToken) {
  const { user, business, memberRole } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const [hydratedBiz, docRows, categories, auditHistory] = await Promise.all([
    hydrateBusinessRecord(business),
    db
      .select()
      .from(businessVerificationDocuments)
      .where(eq(businessVerificationDocuments.businessId, business.id))
      .orderBy(desc(businessVerificationDocuments.createdAt)),
    listMarketplaceCategories(false),
    db
      .select()
      .from(businessAuditLogs)
      .where(eq(businessAuditLogs.businessId, business.id))
      .orderBy(desc(businessAuditLogs.createdAt)),
  ]);

  const documents = await Promise.all(
    docRows.map(async (doc) => ({
      ...doc,
      signedUrl: await safeSignedUrl(doc.storagePath),
    })),
  );

  return {
    user,
    business: hydratedBiz,
    memberRole,
    documents,
    categories,
    auditHistory: auditHistory.slice(0, 20),
  };
}

export async function upsertBusinessOnboardingProfile(
  decodedToken: DecodedIdToken,
  input: {
    name: string;
    businessType: string;
    description?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    location?: string | null;
    postalCode?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    googlePlaceId?: string | null;
    website?: string | null;
    registrationNumber?: string | null;
    timezone?: string | null;
    operatingHours?: Record<string, OperatingHoursEntry> | null;
    supportedSpecies?: string[] | null;
    resubmitForVerification?: boolean;
  },
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  if (business.isSuspended) {
    throw new PortalAuthorizationError('Suspended business profiles cannot be modified.');
  }

  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    throw new PortalValidationError('Business name must be at least 2 characters.');
  }

  const timezone = input.timezone?.trim() || business.timezone || 'Asia/Kolkata';
  if (!validateTimezone(timezone)) {
    throw new PortalValidationError('Please select a valid IANA timezone.');
  }

  const supportedSpecies =
    input.supportedSpecies && input.supportedSpecies.length > 0
      ? input.supportedSpecies.map((s) => s.trim()).filter(Boolean)
      : business.supportedSpecies?.length
        ? business.supportedSpecies
        : ALL_PET_SPECIES_OPTIONS;

  const trimmedReg = input.registrationNumber?.trim() || null;
  const trimmedType = input.businessType.trim() || business.businessType;
  const trimmedAddress = input.address?.trim() || null;
  const trimmedCity = input.city?.trim() || null;

  const criticalCredentialsChanged =
    trimmedName !== business.name ||
    trimmedType !== business.businessType ||
    trimmedReg !== (business.registrationNumber ?? null) ||
    trimmedAddress !== (business.address ?? null) ||
    trimmedCity !== (business.city ?? null);

  let nextStatus = business.verificationStatus as BusinessVerificationStatus;
  let nextReverify = business.reverificationRequired;
  let nextRejectionReason = business.rejectionReason;
  let nextInfoRequestedReason = business.infoRequestedReason;
  let verifiedAt = business.verifiedAt;

  if (business.verificationStatus === 'verified' && criticalCredentialsChanged) {
    nextStatus = 'pending';
    nextReverify = true;
    verifiedAt = null;
  } else if (
    (business.verificationStatus === 'rejected' ||
      business.verificationStatus === 'requires_info') &&
    (input.resubmitForVerification || criticalCredentialsChanged)
  ) {
    nextStatus = 'pending';
    nextReverify = false;
    nextRejectionReason = null;
    nextInfoRequestedReason = null;
  }

  const nextLocation = input.location?.trim() || null;
  const nextPostalCode =
    input.postalCode !== undefined ? input.postalCode?.trim() || null : business.postalCode ?? null;

  let nextLat =
    input.latitude !== undefined
      ? (isValidCoordinatePair(input.latitude, input.longitude) ? input.latitude : null)
      : business.latitude ?? null;
  let nextLng =
    input.longitude !== undefined
      ? (isValidCoordinatePair(input.latitude, input.longitude) ? input.longitude : null)
      : business.longitude ?? null;
  let nextPlaceId =
    input.googlePlaceId !== undefined
      ? input.googlePlaceId?.trim() || null
      : business.googlePlaceId ?? null;
  let nextGeocodedAt = business.geocodedAt ?? null;
  let nextGeocodeSource = business.geocodeSource ?? null;

  if (input.latitude !== undefined && isValidCoordinatePair(input.latitude, input.longitude)) {
    nextGeocodedAt = new Date();
    nextGeocodeSource = 'provider_manual';
  } else {
    const locationChanged =
      trimmedAddress !== (business.address ?? null) ||
      trimmedCity !== (business.city ?? null) ||
      nextLocation !== (business.location ?? null) ||
      nextPostalCode !== (business.postalCode ?? null);

    if ((locationChanged || !isValidCoordinatePair(nextLat, nextLng)) && (trimmedAddress || nextLocation || trimmedCity || nextPostalCode)) {
      const geoQuery = [trimmedAddress, nextLocation, trimmedCity, nextPostalCode]
        .filter(Boolean)
        .join(', ');
      if (geoQuery.length >= 3) {
        try {
          const matches = await geocodeAddressServer(geoQuery);
          if (matches[0]) {
            nextLat = matches[0].latitude;
            nextLng = matches[0].longitude;
            nextPlaceId = nextPlaceId ?? matches[0].placeId ?? null;
            nextGeocodedAt = new Date();
            nextGeocodeSource = 'google_geocoding';
          }
        } catch {
          // Non-fatal geocoding
        }
      }
    }
  }

  const updatedRows = await db
    .update(businesses)
    .set({
      firebaseUid: business.firebaseUid || user.firebaseUid,
      name: trimmedName,
      businessType: trimmedType,
      description: input.description?.trim() || null,
      email: input.email?.trim() || business.email || user.email,
      phone: input.phone?.trim() || null,
      address: trimmedAddress,
      city: trimmedCity,
      location: nextLocation,
      postalCode: nextPostalCode,
      latitude: nextLat,
      longitude: nextLng,
      googlePlaceId: nextPlaceId,
      geocodedAt: nextGeocodedAt,
      geocodeSource: nextGeocodeSource,
      website: input.website?.trim() || null,
      registrationNumber: trimmedReg,
      timezone,
      operatingHours:
        input.operatingHours && Object.keys(input.operatingHours).length > 0
          ? input.operatingHours
          : business.operatingHours && Object.keys(business.operatingHours).length > 0
            ? business.operatingHours
            : DEFAULT_OPERATING_HOURS,
      supportedSpecies,
      verificationStatus: nextStatus,
      reverificationRequired: nextReverify,
      rejectionReason: nextRejectionReason,
      infoRequestedReason: nextInfoRequestedReason,
      verifiedAt,
      updatedAt: new Date(),
    })
    .where(eq(businesses.id, business.id))
    .returning();

  const updated = updatedRows[0];

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'business',
    entityId: business.id,
    action: nextStatus === 'pending' && business.verificationStatus === 'verified'
      ? 'reverification_triggered'
      : 'profile_updated',
    summary:
      nextStatus === 'pending' && business.verificationStatus === 'verified'
        ? `Business "${updated.name}" edited verified credentials and entered admin re-verification.`
        : `Updated business profile for "${updated.name}".`,
  });

  const isFirstSubmission =
    nextStatus === 'pending' &&
    ((!business.registrationNumber && Boolean(trimmedReg)) ||
      (!business.description && Boolean(input.description?.trim())));
  const isResubmission =
    nextStatus === 'pending' &&
    (business.verificationStatus === 'rejected' || business.verificationStatus === 'requires_info');
  const isReverification =
    nextStatus === 'pending' && business.verificationStatus === 'verified';

  if (isReverification) {
    await notifyPlatformAdmins({
      title: 'Business Re-Verification Required',
      message: `"${updated.name}" updated verified credentials and awaits administrator re-verification.`,
      category: 'business_verification',
    });
  } else if (isResubmission || isFirstSubmission) {
    await notifyPlatformAdmins({
      title: isResubmission ? 'Business Verification Resubmitted' : 'New Business Verification Request',
      message: `"${updated.name}" submitted onboarding details for marketplace approval.`,
      category: 'business_verification',
    });
  }

  return hydrateBusinessRecord(updated);
}

export async function setBusinessMediaAsset(
  decodedToken: DecodedIdToken,
  kind: 'logo' | 'cover' | 'gallery',
  storagePath: string,
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  if (kind === 'logo') {
    if (business.logoPath && business.logoPath !== storagePath) {
      await deletePetMediaObject(business.logoPath).catch(() => undefined);
    }
    const [updated] = await db
      .update(businesses)
      .set({ logoPath: storagePath, updatedAt: new Date() })
      .where(eq(businesses.id, business.id))
      .returning();
    return hydrateBusinessRecord(updated);
  }

  if (kind === 'cover') {
    if (business.coverPhotoPath && business.coverPhotoPath !== storagePath) {
      await deletePetMediaObject(business.coverPhotoPath).catch(() => undefined);
    }
    const [updated] = await db
      .update(businesses)
      .set({ coverPhotoPath: storagePath, updatedAt: new Date() })
      .where(eq(businesses.id, business.id))
      .returning();
    return hydrateBusinessRecord(updated);
  }

  const nextGallery = [...(business.galleryPaths ?? []), storagePath].slice(-12);
  const [updated] = await db
    .update(businesses)
    .set({ galleryPaths: nextGallery, updatedAt: new Date() })
    .where(eq(businesses.id, business.id))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'business',
    entityId: business.id,
    action: 'media_uploaded',
    summary: `Uploaded ${kind} visual asset for business profile.`,
  });

  return hydrateBusinessRecord(updated);
}

export async function removeBusinessGalleryPhoto(
  decodedToken: DecodedIdToken,
  storagePath: string,
) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });
  const current = business.galleryPaths ?? [];
  if (!current.includes(storagePath)) {
    throw new PortalNotFoundError('Gallery photo not found on this business profile.');
  }
  await deletePetMediaObject(storagePath).catch(() => undefined);
  const next = current.filter((p) => p !== storagePath);
  const [updated] = await db
    .update(businesses)
    .set({ galleryPaths: next, updatedAt: new Date() })
    .where(eq(businesses.id, business.id))
    .returning();
  return hydrateBusinessRecord(updated);
}

export async function addBusinessVerificationDoc(
  decodedToken: DecodedIdToken,
  doc: {
    documentCategory: string;
    documentName: string;
    storagePath: string;
    mimeType: string;
    byteSize: number;
  },
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const [created] = await db
    .insert(businessVerificationDocuments)
    .values({
      businessId: business.id,
      ownerFirebaseUid: user.firebaseUid,
      documentCategory: doc.documentCategory,
      documentName: doc.documentName,
      storagePath: doc.storagePath,
      mimeType: doc.mimeType,
      byteSize: doc.byteSize,
    })
    .returning();

  if (
    business.verificationStatus === 'rejected' ||
    business.verificationStatus === 'requires_info'
  ) {
    await db
      .update(businesses)
      .set({
        verificationStatus: 'pending',
        rejectionReason: null,
        infoRequestedReason: null,
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, business.id));
  }

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'business_document',
    entityId: created.id,
    action: 'document_uploaded',
    summary: `Uploaded verification document "${doc.documentName}" (${doc.documentCategory}).`,
  });

  await notifyPlatformAdmins({
    title: 'Business Verification Document Uploaded',
    message: `"${business.name}" uploaded "${doc.documentName}" (${doc.documentCategory}) for verification review.`,
    category: 'business_verification',
  });

  return {
    ...created,
    signedUrl: await safeSignedUrl(created.storagePath),
  };
}

export async function deleteBusinessVerificationDoc(
  decodedToken: DecodedIdToken,
  docId: string,
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const rows = await db
    .select()
    .from(businessVerificationDocuments)
    .where(
      and(
        eq(businessVerificationDocuments.id, docId),
        eq(businessVerificationDocuments.businessId, business.id),
      ),
    )
    .limit(1);

  const doc = rows[0];
  if (!doc) return null;

  await deletePetMediaObject(doc.storagePath).catch(() => undefined);
  await db
    .delete(businessVerificationDocuments)
    .where(eq(businessVerificationDocuments.id, doc.id));

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'business_document',
    entityId: doc.id,
    action: 'document_deleted',
    summary: `Removed verification document "${doc.documentName}".`,
  });

  return { deleted: true };
}

// ============================================================================
// BUSINESS DASHBOARD & ANALYTICS (REAL RECORDS ONLY — NO FAKE REVENUE)
// ============================================================================

export async function getBusinessDashboardOverview(decodedToken: DecodedIdToken) {
  const { business, memberRole } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const [
    hydratedBiz,
    bizServices,
    bizBookings,
    bizStaff,
    bizReviews,
    allUsers,
    allPets,
    auditRows,
  ] = await Promise.all([
    hydrateBusinessRecord(business),
    db.select().from(services).where(eq(services.businessId, business.id)),
    db.select().from(bookings).where(eq(bookings.businessId, business.id)),
    db.select().from(businessStaff).where(eq(businessStaff.businessId, business.id)),
    db.select().from(reviews).where(eq(reviews.businessId, business.id)),
    db.select().from(users),
    db.select().from(pets),
    db
      .select()
      .from(businessAuditLogs)
      .where(eq(businessAuditLogs.businessId, business.id))
      .orderBy(desc(businessAuditLogs.createdAt)),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const petMap = new Map(allPets.map((p) => [p.id, p]));
  const serviceMap = new Map(bizServices.map((s) => [s.id, s]));

  const pendingBookings = bizBookings.filter((b) => b.status === 'pending').length;
  const confirmedBookings = bizBookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'rescheduled',
  ).length;
  const completedBookings = bizBookings.filter((b) => b.status === 'completed').length;
  const cancelledBookings = bizBookings.filter((b) => b.status === 'cancelled').length;

  const uniqueCustomerIds = new Set(bizBookings.map((b) => b.customerId));

  const nowMs = Date.now();
  const upcomingAppointments = bizBookings
    .filter(
      (b) =>
        (b.status === 'pending' || b.status === 'confirmed' || b.status === 'rescheduled') &&
        new Date(b.scheduledAt).getTime() >= nowMs - 86400000,
    )
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
    .slice(0, 8)
    .map((b) => {
      const cust = userMap.get(b.customerId);
      const pet = b.petId ? petMap.get(b.petId) : undefined;
      const svc = serviceMap.get(b.serviceId);
      return {
        ...b,
        customerName: cust?.fullName ?? 'Pet Owner',
        petName: pet?.name ?? null,
        petCategory: pet?.category ?? null,
        serviceName: svc?.name ?? 'Pet Service',
      };
    });

  // Popular services computed purely from real bookings
  const bookingCountByService = new Map<string, number>();
  for (const b of bizBookings) {
    if (b.status !== 'rejected' && b.status !== 'cancelled') {
      bookingCountByService.set(
        b.serviceId,
        (bookingCountByService.get(b.serviceId) ?? 0) + 1,
      );
    }
  }
  const popularServices = bizServices
    .filter((s) => !s.isArchived)
    .map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      priceCents: s.priceCents,
      currency: s.currency,
      isActive: s.isActive,
      bookingCount: bookingCountByService.get(s.id) ?? 0,
    }))
    .sort((a, b) => b.bookingCount - a.bookingCount)
    .slice(0, 5);

  // Published reviews & real average rating
  const visibleReviews = bizReviews
    .filter((r) => r.moderationStatus !== 'hidden')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const avgRating =
    visibleReviews.length > 0
      ? Number(
          (
            visibleReviews.reduce((sum, r) => sum + r.rating, 0) / visibleReviews.length
          ).toFixed(2),
        )
      : null;

  const recentReviews = visibleReviews.slice(0, 5).map((r) => ({
    ...r,
    authorName: userMap.get(r.authorId)?.fullName ?? 'Pet Owner',
    serviceName: r.serviceId ? serviceMap.get(r.serviceId)?.name ?? null : null,
  }));

  // Revenue ONLY counts real 'paid' bookings (never estimates or fake numbers)
  const paidBookings = bizBookings.filter((b) => b.paymentStatus === 'paid');
  const recordedRevenueCents = paidBookings.reduce((sum, b) => sum + b.totalPriceCents, 0);

  return {
    business: hydratedBiz,
    memberRole,
    metrics: {
      totalBookings: bizBookings.length,
      pendingBookings,
      confirmedBookings,
      completedBookings,
      cancelledBookings,
      totalCustomers: uniqueCustomerIds.size,
      activeServicesCount: bizServices.filter((s) => !s.isArchived).length,
      publishedServicesCount: bizServices.filter((s) => s.isActive && !s.isArchived).length,
      activeStaffCount: bizStaff.filter((st) => st.isActive).length,
      averageRating: avgRating,
      reviewCount: visibleReviews.length,
    },
    paymentSummary: {
      onlinePaymentsEnabled: false,
      paidBookingsCount: paidBookings.length,
      recordedRevenueCents,
      currency: 'INR',
      notice:
        paidBookings.length === 0
          ? 'Online payments are not yet connected. Revenue displays ₹0 until real payment transactions are recorded.'
          : null,
    },
    popularServices,
    upcomingAppointments,
    recentReviews,
    recentActivity: auditRows.slice(0, 10),
  };
}

// ============================================================================
// SERVICES CRUD & PUBLISHING
// ============================================================================

export async function listBusinessOwnServices(decodedToken: DecodedIdToken) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const rows = await db
    .select()
    .from(services)
    .where(eq(services.businessId, business.id))
    .orderBy(desc(services.updatedAt));

  return Promise.all(rows.map(hydrateServiceRecord));
}

export async function createBusinessService(
  decodedToken: DecodedIdToken,
  input: {
    name: string;
    category: string;
    categoryId?: string | null;
    description?: string | null;
    durationMinutes: number;
    priceInr: number;
    currency?: string;
    supportedSpeciesSlugs?: string[];
    serviceLocation?: string;
    bookingPolicy?: string | null;
    isActive?: boolean;
  },
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  await ensureDefaultBusinessCategories();
  const wantPublished = input.isActive !== undefined ? input.isActive : business.verificationStatus === 'verified';

  if (wantPublished && (business.verificationStatus !== 'verified' || business.reverificationRequired)) {
    throw new PortalAuthorizationError(
      'Your business must be verified by an administrator before publishing live services. Save as a draft until approved.',
    );
  }

  const categories = await listMarketplaceCategories(true);
  const matchedCat =
    (input.categoryId ? categories.find((c) => c.id === input.categoryId) : null) ??
    categories.find((c) => c.name.toLowerCase() === input.category.trim().toLowerCase());

  const priceCents = Math.max(0, Math.round(input.priceInr * 100));
  const speciesList =
    input.supportedSpeciesSlugs && input.supportedSpeciesSlugs.length > 0
      ? input.supportedSpeciesSlugs
      : business.supportedSpecies?.length
        ? business.supportedSpecies
        : ALL_PET_SPECIES_OPTIONS;

  const [created] = await db
    .insert(services)
    .values({
      businessId: business.id,
      categoryId: matchedCat?.id ?? null,
      name: input.name.trim(),
      category: matchedCat?.name ?? input.category.trim(),
      description: input.description?.trim() || null,
      durationMinutes: Math.max(15, Math.min(720, Math.round(input.durationMinutes))),
      priceCents,
      currency: input.currency?.trim().toUpperCase() || 'INR',
      supportedSpeciesSlugs: speciesList,
      serviceLocation: input.serviceLocation?.trim() || 'In-Store / Studio',
      bookingPolicy: input.bookingPolicy?.trim() || null,
      isActive: wantPublished,
      isArchived: false,
    })
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'service',
    entityId: created.id,
    action: 'service_created',
    summary: `Created service "${created.name}" (${created.category}, ${wantPublished ? 'published' : 'draft'}).`,
  });

  return hydrateServiceRecord(created);
}

export async function updateBusinessService(
  decodedToken: DecodedIdToken,
  serviceId: string,
  input: {
    name?: string;
    category?: string;
    categoryId?: string | null;
    description?: string | null;
    durationMinutes?: number;
    priceInr?: number;
    currency?: string;
    supportedSpeciesSlugs?: string[];
    serviceLocation?: string;
    bookingPolicy?: string | null;
    isActive?: boolean;
    isArchived?: boolean;
  },
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const existingRows = await db
    .select()
    .from(services)
    .where(and(eq(services.id, serviceId), eq(services.businessId, business.id)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new PortalNotFoundError('Service not found for your business.');
  }

  if (
    input.isActive === true &&
    (business.verificationStatus !== 'verified' || business.reverificationRequired)
  ) {
    throw new PortalAuthorizationError(
      'Your business must be verified by an administrator before publishing services to the marketplace.',
    );
  }

  let nextCategoryId = existing.categoryId;
  let nextCategoryName = existing.category;
  if (input.category !== undefined || input.categoryId !== undefined) {
    const categories = await listMarketplaceCategories(true);
    const matched =
      (input.categoryId ? categories.find((c) => c.id === input.categoryId) : null) ??
      (input.category
        ? categories.find((c) => c.name.toLowerCase() === input.category!.trim().toLowerCase())
        : null);
    if (matched) {
      nextCategoryId = matched.id;
      nextCategoryName = matched.name;
    } else if (input.category) {
      nextCategoryName = input.category.trim();
    }
  }

  const [updated] = await db
    .update(services)
    .set({
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      categoryId: nextCategoryId,
      category: nextCategoryName,
      ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
      ...(input.durationMinutes !== undefined
        ? { durationMinutes: Math.max(15, Math.min(720, Math.round(input.durationMinutes))) }
        : {}),
      ...(input.priceInr !== undefined
        ? { priceCents: Math.max(0, Math.round(input.priceInr * 100)) }
        : {}),
      ...(input.currency !== undefined
        ? { currency: input.currency.trim().toUpperCase() || 'INR' }
        : {}),
      ...(input.supportedSpeciesSlugs !== undefined
        ? { supportedSpeciesSlugs: input.supportedSpeciesSlugs }
        : {}),
      ...(input.serviceLocation !== undefined
        ? { serviceLocation: input.serviceLocation.trim() || 'In-Store / Studio' }
        : {}),
      ...(input.bookingPolicy !== undefined
        ? { bookingPolicy: input.bookingPolicy?.trim() || null }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.isArchived !== undefined
        ? {
            isArchived: input.isArchived,
            ...(input.isArchived ? { isActive: false } : {}),
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(services.id, existing.id))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'service',
    entityId: updated.id,
    action: 'service_updated',
    summary: `Updated service "${updated.name}".`,
  });

  return hydrateServiceRecord(updated);
}

export async function addBusinessServiceImage(
  decodedToken: DecodedIdToken,
  serviceId: string,
  storagePath: string,
) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const existingRows = await db
    .select()
    .from(services)
    .where(and(eq(services.id, serviceId), eq(services.businessId, business.id)))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new PortalNotFoundError('Service not found.');
  }

  const nextImages = [...(existing.imagePaths ?? []), storagePath].slice(-8);
  const [updated] = await db
    .update(services)
    .set({
      primaryImagePath: existing.primaryImagePath || storagePath,
      imagePaths: nextImages,
      updatedAt: new Date(),
    })
    .where(eq(services.id, existing.id))
    .returning();

  return hydrateServiceRecord(updated);
}

export async function removeBusinessServiceImage(
  decodedToken: DecodedIdToken,
  serviceId: string,
  storagePath: string,
) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const existingRows = await db
    .select()
    .from(services)
    .where(and(eq(services.id, serviceId), eq(services.businessId, business.id)))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new PortalNotFoundError('Service not found.');
  }

  const nextImages = (existing.imagePaths ?? []).filter((p) => p !== storagePath);
  const nextPrimary =
    existing.primaryImagePath === storagePath ? nextImages[0] ?? null : existing.primaryImagePath;

  await deletePetMediaObject(storagePath).catch(() => undefined);

  const [updated] = await db
    .update(services)
    .set({
      primaryImagePath: nextPrimary,
      imagePaths: nextImages,
      updatedAt: new Date(),
    })
    .where(eq(services.id, existing.id))
    .returning();

  return hydrateServiceRecord(updated);
}

// ============================================================================
// STAFF MANAGEMENT (STRICTLY SCOPED TO OWNING BUSINESS)
// ============================================================================

export async function listBusinessStaffMembers(decodedToken: DecodedIdToken) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const [staffRows, bizBookings] = await Promise.all([
    db
      .select()
      .from(businessStaff)
      .where(eq(businessStaff.businessId, business.id))
      .orderBy(desc(businessStaff.createdAt)),
    db.select().from(bookings).where(eq(bookings.businessId, business.id)),
  ]);

  return staffRows.map((member) => {
    const memberBookings = bizBookings.filter((b) => b.staffId === member.id);
    return {
      ...member,
      totalAssignedBookings: memberBookings.length,
      completedAssignedBookings: memberBookings.filter((b) => b.status === 'completed').length,
      upcomingAssignedBookings: memberBookings.filter(
        (b) => b.status === 'pending' || b.status === 'confirmed' || b.status === 'rescheduled',
      ).length,
    };
  });
}

export async function createBusinessStaffMember(
  decodedToken: DecodedIdToken,
  input: {
    fullName: string;
    email: string;
    phone?: string | null;
    role: BusinessStaffRole;
    specialization?: string | null;
    availabilitySummary?: string | null;
    staffFirebaseUid?: string | null;
  },
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const normalizedEmail = input.email.trim().toLowerCase();
  let linkedUid = input.staffFirebaseUid?.trim() || null;

  if (!linkedUid) {
    const matchingUserRows = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (matchingUserRows[0]) {
      linkedUid = matchingUserRows[0].firebaseUid;
    }
  }

  const [created] = await db
    .insert(businessStaff)
    .values({
      businessId: business.id,
      ownerFirebaseUid: business.firebaseUid || user.firebaseUid,
      staffFirebaseUid: linkedUid,
      fullName: input.fullName.trim(),
      email: normalizedEmail,
      phone: input.phone?.trim() || null,
      role: input.role,
      specialization: input.specialization?.trim() || null,
      availabilitySummary: input.availabilitySummary?.trim() || null,
      isActive: true,
    })
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'business_staff',
    entityId: created.id,
    action: 'staff_added',
    summary: `Added staff member "${created.fullName}" as ${created.role}.`,
  });

  return created;
}

export async function updateBusinessStaffMember(
  decodedToken: DecodedIdToken,
  staffId: string,
  input: {
    fullName?: string;
    email?: string;
    phone?: string | null;
    role?: BusinessStaffRole;
    specialization?: string | null;
    availabilitySummary?: string | null;
    isActive?: boolean;
  },
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager'],
  });

  const existingRows = await db
    .select()
    .from(businessStaff)
    .where(and(eq(businessStaff.id, staffId), eq(businessStaff.businessId, business.id)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new PortalNotFoundError('Staff member not found for this business.');
  }

  const [updated] = await db
    .update(businessStaff)
    .set({
      ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
      ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
      ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.specialization !== undefined
        ? { specialization: input.specialization?.trim() || null }
        : {}),
      ...(input.availabilitySummary !== undefined
        ? { availabilitySummary: input.availabilitySummary?.trim() || null }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(businessStaff.id, existing.id))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'business_staff',
    entityId: updated.id,
    action: input.isActive === false ? 'staff_deactivated' : 'staff_updated',
    summary: `${input.isActive === false ? 'Deactivated' : 'Updated'} staff member "${updated.fullName}".`,
  });

  return updated;
}

export async function getBusinessStaffBookings(
  decodedToken: DecodedIdToken,
  staffId: string,
) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const staffRows = await db
    .select()
    .from(businessStaff)
    .where(and(eq(businessStaff.id, staffId), eq(businessStaff.businessId, business.id)))
    .limit(1);
  if (!staffRows[0]) {
    throw new PortalNotFoundError('Staff member not found.');
  }

  const [staffBookings, bizServices, allUsers, allPets] = await Promise.all([
    db
      .select()
      .from(bookings)
      .where(and(eq(bookings.businessId, business.id), eq(bookings.staffId, staffId)))
      .orderBy(desc(bookings.scheduledAt)),
    db.select().from(services).where(eq(services.businessId, business.id)),
    db.select().from(users),
    db.select().from(pets),
  ]);

  const serviceMap = new Map(bizServices.map((s) => [s.id, s]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const petMap = new Map(allPets.map((p) => [p.id, p]));

  return staffBookings.map((b) => ({
    ...b,
    serviceName: serviceMap.get(b.serviceId)?.name ?? 'Service',
    customerName: userMap.get(b.customerId)?.fullName ?? 'Pet Owner',
    petName: b.petId ? petMap.get(b.petId)?.name ?? null : null,
  }));
}

// ============================================================================
// BUSINESS CUSTOMER CRM (SCOPED TO REAL BOOKING RELATIONSHIPS)
// ============================================================================

export async function listBusinessCustomers(decodedToken: DecodedIdToken, search?: string) {
  const { business } = await requireBusinessMemberAccess(decodedToken, {
    allowCreateProfile: true,
  });

  const [bizBookings, crmRows, allUsers, allPets, bizServices] = await Promise.all([
    db
      .select()
      .from(bookings)
      .where(eq(bookings.businessId, business.id))
      .orderBy(desc(bookings.scheduledAt)),
    db.select().from(businessCustomers).where(eq(businessCustomers.businessId, business.id)),
    db.select().from(users),
    db.select().from(pets),
    db.select().from(services).where(eq(services.businessId, business.id)),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const petMap = new Map(allPets.map((p) => [p.id, p]));
  const serviceMap = new Map(bizServices.map((s) => [s.id, s]));
  const crmMap = new Map(crmRows.map((c) => [c.customerUserId, c]));

  // Only aggregate customers who have real bookings with THIS business
  const byCustomerId = new Map<string, typeof bizBookings>();
  for (const booking of bizBookings) {
    const arr = byCustomerId.get(booking.customerId) ?? [];
    arr.push(booking);
    byCustomerId.set(booking.customerId, arr);
  }

  const query = search?.trim().toLowerCase() ?? '';
  const results = [];

  for (const [customerUserId, customerBookings] of byCustomerId.entries()) {
    const custUser = userMap.get(customerUserId);
    if (!custUser) continue;
    const crm = crmMap.get(customerUserId);

    const petSummariesMap = new Map<
      string,
      {
        id: string;
        name: string;
        category: string;
        species: string;
        breed: string | null;
        allergies: string | null;
        specialCareRequirements: string | null;
      }
    >();
    for (const b of customerBookings) {
      if (b.petId) {
        const p = petMap.get(b.petId);
        if (p && !petSummariesMap.has(p.id)) {
          petSummariesMap.set(p.id, {
            id: p.id,
            name: p.name,
            category: p.category,
            species: p.species,
            breed: p.breed,
            allergies: p.allergies,
            specialCareRequirements: p.specialCareRequirements,
          });
        }
      }
    }

    const item = {
      customerUserId: custUser.id,
      customerFirebaseUid: custUser.firebaseUid,
      fullName: custUser.fullName,
      email: custUser.email,
      phone: custUser.phone,
      notes: crm?.notes ?? '',
      tags: crm?.tags ?? [],
      totalBookings: customerBookings.length,
      completedBookings: customerBookings.filter((b) => b.status === 'completed').length,
      lastBookingAt: customerBookings[0]?.scheduledAt ?? crm?.lastBookingAt ?? null,
      pets: Array.from(petSummariesMap.values()),
      bookingHistory: customerBookings.slice(0, 12).map((b) => ({
        id: b.id,
        serviceName: serviceMap.get(b.serviceId)?.name ?? 'Service',
        petName: b.petId ? petMap.get(b.petId)?.name ?? null : null,
        status: b.status,
        bookingDate: b.bookingDate,
        startTime: b.startTime,
        totalPriceCents: b.totalPriceCents,
        currency: b.currency,
        scheduledAt: b.scheduledAt,
      })),
    };

    if (query) {
      const hay = [
        item.fullName,
        item.email,
        item.phone ?? '',
        ...item.pets.map((p) => `${p.name} ${p.species} ${p.breed ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) continue;
    }

    results.push(item);
  }

  return results.sort(
    (a, b) =>
      new Date(b.lastBookingAt ?? 0).getTime() - new Date(a.lastBookingAt ?? 0).getTime(),
  );
}

export async function updateBusinessCustomerNotes(
  decodedToken: DecodedIdToken,
  customerFirebaseUid: string,
  input: { notes?: string | null; tags?: string[] },
) {
  const { user, business } = await requireBusinessMemberAccess(decodedToken, {
    requireActiveBusiness: true,
    allowedStaffRoles: ['business_owner', 'business_manager', 'service_staff'],
  });

  const targetUserRows = await db
    .select()
    .from(users)
    .where(eq(users.firebaseUid, customerFirebaseUid))
    .limit(1);
  const targetUser = targetUserRows[0];
  if (!targetUser) {
    throw new PortalNotFoundError('Customer account not found.');
  }

  // Enforce strict booking relationship before allowing CRM notes
  const linkedBookings = await db
    .select()
    .from(bookings)
    .where(
      and(eq(bookings.businessId, business.id), eq(bookings.customerId, targetUser.id)),
    )
    .limit(1);
  if (linkedBookings.length === 0) {
    throw new PortalAuthorizationError(
      'You can only manage notes for customers with bookings at your business.',
    );
  }

  const existingCrmRows = await db
    .select()
    .from(businessCustomers)
    .where(
      and(
        eq(businessCustomers.businessId, business.id),
        eq(businessCustomers.customerFirebaseUid, customerFirebaseUid),
      ),
    )
    .limit(1);

  let saved;
  if (existingCrmRows[0]) {
    const [updated] = await db
      .update(businessCustomers)
      .set({
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        updatedAt: new Date(),
      })
      .where(eq(businessCustomers.id, existingCrmRows[0].id))
      .returning();
    saved = updated;
  } else {
    const [inserted] = await db
      .insert(businessCustomers)
      .values({
        businessId: business.id,
        customerUserId: targetUser.id,
        customerFirebaseUid,
        notes: input.notes?.trim() || null,
        tags: input.tags ?? [],
        lastBookingAt: linkedBookings[0].scheduledAt,
      })
      .returning();
    saved = inserted;
  }

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: business.id,
    entityType: 'business_customer',
    entityId: saved.id,
    action: 'customer_notes_updated',
    summary: `Updated customer notes for ${targetUser.fullName}.`,
  });

  return saved;
}

// ============================================================================
// PUBLIC MARKETPLACE DISCOVERY (VERIFIED & PUBLISHED ONLY)
// ============================================================================

export async function listPublicMarketplaceBusinesses(filters?: {
  q?: string;
  category?: string;
  species?: string;
  city?: string;
  sort?: string;
}) {
  await ensureDefaultBusinessCategories();

  const [allBusinesses, allServices, allReviews] = await Promise.all([
    db.select().from(businesses),
    db.select().from(services),
    db.select().from(reviews),
  ]);

  const verifiedActiveBusinesses = allBusinesses.filter(
    (b) =>
      b.verificationStatus === 'verified' &&
      !b.isSuspended &&
      !b.reverificationRequired,
  );

  const query = filters?.q?.trim().toLowerCase() ?? '';
  const catFilter = filters?.category?.trim().toLowerCase() ?? '';
  const speciesFilter = filters?.species?.trim().toLowerCase() ?? '';
  const cityFilter = filters?.city?.trim().toLowerCase() ?? '';

  const enriched = await Promise.all(
    verifiedActiveBusinesses.map(async (biz) => {
      const publishedServices = allServices.filter(
        (s) => s.businessId === biz.id && s.isActive && !s.isArchived,
      );
      const bizReviews = allReviews.filter(
        (r) => r.businessId === biz.id && r.moderationStatus === 'published',
      );
      const averageRating =
        bizReviews.length > 0
          ? Number(
              (
                bizReviews.reduce((sum, r) => sum + r.rating, 0) / bizReviews.length
              ).toFixed(2),
            )
          : null;

      const prices = publishedServices.map((s) => s.priceCents);
      const minPriceCents = prices.length > 0 ? Math.min(...prices) : null;
      const maxPriceCents = prices.length > 0 ? Math.max(...prices) : null;

      const hydrated = await hydrateBusinessRecord(biz);

      return {
        ...hydrated,
        publishedServiceCount: publishedServices.length,
        serviceCategories: Array.from(new Set(publishedServices.map((s) => s.category))),
        minPriceCents,
        maxPriceCents,
        currency: publishedServices[0]?.currency ?? 'INR',
        averageRating,
        reviewCount: bizReviews.length,
      };
    }),
  );

  const filtered = enriched.filter((biz) => {
    if (catFilter && catFilter !== 'all') {
      const matchesPrimary = biz.businessType.toLowerCase() === catFilter;
      const matchesSvc = biz.serviceCategories.some((c) => c.toLowerCase() === catFilter);
      if (!matchesPrimary && !matchesSvc) return false;
    }
    if (speciesFilter && speciesFilter !== 'all') {
      const matchesSpecies = biz.supportedSpecies.some((sp) =>
        sp.toLowerCase().includes(speciesFilter),
      );
      if (!matchesSpecies) return false;
    }
    if (cityFilter) {
      const locHay = `${biz.city ?? ''} ${biz.location ?? ''} ${biz.address ?? ''}`.toLowerCase();
      if (!locHay.includes(cityFilter)) return false;
    }
    if (query) {
      const hay = [
        biz.name,
        biz.businessType,
        biz.description ?? '',
        biz.city ?? '',
        biz.location ?? '',
        ...biz.serviceCategories,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const sort = filters?.sort ?? 'rating';
  filtered.sort((a, b) => {
    if (sort === 'price_low') {
      return (a.minPriceCents ?? Number.MAX_SAFE_INTEGER) - (b.minPriceCents ?? Number.MAX_SAFE_INTEGER);
    }
    if (sort === 'price_high') {
      return (b.minPriceCents ?? 0) - (a.minPriceCents ?? 0);
    }
    if (sort === 'newest') {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    if (sort === 'popular') {
      return b.reviewCount - a.reviewCount || (b.averageRating ?? 0) - (a.averageRating ?? 0);
    }
    // default 'rating'
    return (b.averageRating ?? 0) - (a.averageRating ?? 0) || b.publishedServiceCount - a.publishedServiceCount;
  });

  return filtered;
}

export async function listPublicMarketplaceServices(filters?: {
  q?: string;
  category?: string;
  species?: string;
  city?: string;
  minPriceInr?: number;
  maxPriceInr?: number;
  sort?: string;
}) {
  await ensureDefaultBusinessCategories();

  const [allBusinesses, allServices, allReviews, allBookings] = await Promise.all([
    db.select().from(businesses),
    db.select().from(services),
    db.select().from(reviews),
    db.select().from(bookings),
  ]);

  const verifiedBizMap = new Map(
    allBusinesses
      .filter(
        (b) =>
          b.verificationStatus === 'verified' &&
          !b.isSuspended &&
          !b.reverificationRequired,
      )
      .map((b) => [b.id, b]),
  );

  const bookingCountByService = new Map<string, number>();
  for (const b of allBookings) {
    if (b.status !== 'rejected' && b.status !== 'cancelled') {
      bookingCountByService.set(b.serviceId, (bookingCountByService.get(b.serviceId) ?? 0) + 1);
    }
  }

  const query = filters?.q?.trim().toLowerCase() ?? '';
  const catFilter = filters?.category?.trim().toLowerCase() ?? '';
  const speciesFilter = filters?.species?.trim().toLowerCase() ?? '';
  const cityFilter = filters?.city?.trim().toLowerCase() ?? '';
  const minCents =
    filters?.minPriceInr !== undefined && Number.isFinite(filters.minPriceInr)
      ? Math.round(filters.minPriceInr * 100)
      : null;
  const maxCents =
    filters?.maxPriceInr !== undefined && Number.isFinite(filters.maxPriceInr)
      ? Math.round(filters.maxPriceInr * 100)
      : null;

  const publishedRows = allServices.filter((svc) => {
    if (!svc.isActive || svc.isArchived) return false;
    const biz = verifiedBizMap.get(svc.businessId);
    if (!biz) return false;
    if (catFilter && catFilter !== 'all' && svc.category.toLowerCase() !== catFilter) return false;
    if (speciesFilter && speciesFilter !== 'all') {
      const spList =
        svc.supportedSpeciesSlugs.length > 0 ? svc.supportedSpeciesSlugs : biz.supportedSpecies;
      if (!spList.some((sp) => sp.toLowerCase().includes(speciesFilter))) return false;
    }
    if (cityFilter) {
      const locHay = `${biz.city ?? ''} ${biz.location ?? ''} ${biz.address ?? ''}`.toLowerCase();
      if (!locHay.includes(cityFilter)) return false;
    }
    if (minCents !== null && svc.priceCents < minCents) return false;
    if (maxCents !== null && svc.priceCents > maxCents) return false;
    if (query) {
      const hay = [
        svc.name,
        svc.category,
        svc.description ?? '',
        biz.name,
        biz.city ?? '',
        biz.location ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const hydrated = await Promise.all(
    publishedRows.map(async (svc) => {
      const biz = verifiedBizMap.get(svc.businessId)!;
      const bizReviews = allReviews.filter(
        (r) => r.businessId === biz.id && r.moderationStatus === 'published',
      );
      const averageRating =
        bizReviews.length > 0
          ? Number(
              (
                bizReviews.reduce((sum, r) => sum + r.rating, 0) / bizReviews.length
              ).toFixed(2),
            )
          : null;

      const [svcHydrated, logoUrl] = await Promise.all([
        hydrateServiceRecord(svc),
        safeSignedUrl(biz.logoPath),
      ]);

      return {
        ...svcHydrated,
        business: {
          id: biz.id,
          name: biz.name,
          businessType: biz.businessType,
          city: biz.city,
          location: biz.location,
          logoUrl,
          verificationStatus: biz.verificationStatus,
          averageRating,
          reviewCount: bizReviews.length,
        },
        bookingCount: bookingCountByService.get(svc.id) ?? 0,
      };
    }),
  );

  const sort = filters?.sort ?? 'rating';
  hydrated.sort((a, b) => {
    if (sort === 'price_low') return a.priceCents - b.priceCents;
    if (sort === 'price_high') return b.priceCents - a.priceCents;
    if (sort === 'popular') return b.bookingCount - a.bookingCount;
    if (sort === 'newest') {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    return (
      (b.business.averageRating ?? 0) - (a.business.averageRating ?? 0) ||
      b.bookingCount - a.bookingCount
    );
  });

  return hydrated;
}

export async function getPublicBusinessProfile(businessId: string) {
  const bizRows = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1);

  const biz = bizRows[0];
  if (
    !biz ||
    biz.verificationStatus !== 'verified' ||
    biz.isSuspended ||
    biz.reverificationRequired
  ) {
    throw new PortalNotFoundError('Verified business listing was not found.');
  }

  const [hydratedBiz, svcRows, revRows, staffRows, availRows, allUsers] = await Promise.all([
    hydrateBusinessRecord(biz),
    db
      .select()
      .from(services)
      .where(and(eq(services.businessId, biz.id), eq(services.isActive, true))),
    db
      .select()
      .from(reviews)
      .where(eq(reviews.businessId, biz.id))
      .orderBy(desc(reviews.createdAt)),
    db
      .select()
      .from(businessStaff)
      .where(and(eq(businessStaff.businessId, biz.id), eq(businessStaff.isActive, true))),
    db.select().from(businessAvailability).where(eq(businessAvailability.businessId, biz.id)),
    db.select().from(users),
  ]);

  const activeServices = await Promise.all(
    svcRows.filter((s) => !s.isArchived).map(hydrateServiceRecord),
  );

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const serviceMap = new Map(svcRows.map((s) => [s.id, s]));

  const publishedReviews = revRows
    .filter((r) => r.moderationStatus === 'published')
    .map((r) => ({
      ...r,
      authorName: userMap.get(r.authorId)?.fullName ?? 'Pet Owner',
      serviceName: r.serviceId ? serviceMap.get(r.serviceId)?.name ?? null : null,
    }));

  const averageRating =
    publishedReviews.length > 0
      ? Number(
          (
            publishedReviews.reduce((sum, r) => sum + r.rating, 0) /
            publishedReviews.length
          ).toFixed(2),
        )
      : null;

  return {
    business: hydratedBiz,
    services: activeServices,
    reviews: publishedReviews,
    ratingSummary: {
      averageRating,
      reviewCount: publishedReviews.length,
    },
    staff: staffRows.map((s) => ({
      id: s.id,
      fullName: s.fullName,
      role: s.role,
      specialization: s.specialization,
      availabilitySummary: s.availabilitySummary,
    })),
    availabilitySummary: availRows.filter((a) => a.isAvailable),
  };
}

export async function reportMarketplaceService(
  decodedToken: DecodedIdToken,
  serviceId: string,
  reason: string,
) {
  const user = await getUserByFirebaseUid(decodedToken.uid);
  if (!user || user.accountStatus === 'suspended') {
    throw new PortalAuthorizationError('Authenticated active account required.');
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length < 5) {
    throw new PortalValidationError('Please provide a brief reason for reporting this service.');
  }

  const rows = await db
    .select()
    .from(services)
    .where(eq(services.id, serviceId))
    .limit(1);
  if (!rows[0]) {
    throw new PortalNotFoundError('Service not found.');
  }

  const [updated] = await db
    .update(services)
    .set({
      isReported: true,
      reportedReason: trimmedReason,
      updatedAt: new Date(),
    })
    .where(eq(services.id, serviceId))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    businessId: rows[0].businessId,
    entityType: 'service',
    entityId: serviceId,
    action: 'service_reported',
    summary: `Service "${rows[0].name}" reported for admin review: ${trimmedReason}`,
  });

  return updated;
}

// ============================================================================
// ADMIN MARKETPLACE VERIFICATION, CATEGORIES, MODERATION & BOOKING MONITOR
// ============================================================================

export async function adminListMarketplaceBusinesses(statusFilter?: string) {
  const [bizRows, allUsers, allDocs, allServices, allBookings] = await Promise.all([
    db.select().from(businesses).orderBy(desc(businesses.createdAt)),
    db.select().from(users),
    db.select().from(businessVerificationDocuments),
    db.select().from(services),
    db.select().from(bookings),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  const filtered =
    statusFilter && statusFilter !== 'all'
      ? bizRows.filter((b) => b.verificationStatus === statusFilter)
      : bizRows;

  return Promise.all(
    filtered.map(async (b) => {
      const owner = userMap.get(b.ownerId);
      const bizDocs = allDocs.filter((d) => d.businessId === b.id);
      const hydratedDocs = await Promise.all(
        bizDocs.map(async (d) => ({
          ...d,
          signedUrl: await safeSignedUrl(d.storagePath),
        })),
      );
      const hydratedBiz = await hydrateBusinessRecord(b);
      return {
        ...hydratedBiz,
        ownerName: owner?.fullName ?? 'Business Owner',
        ownerEmail: owner?.email ?? b.email ?? '',
        ownerAccountStatus: owner?.accountStatus ?? 'active',
        documents: hydratedDocs,
        serviceCount: allServices.filter((s) => s.businessId === b.id && !s.isArchived).length,
        bookingCount: allBookings.filter((bk) => bk.businessId === b.id).length,
      };
    }),
  );
}

export async function adminSetBusinessVerificationStatus(params: {
  businessId: string;
  adminFirebaseUid: string;
  status: BusinessVerificationStatus;
  reason?: string | null;
}) {
  const rows = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, params.businessId))
    .limit(1);
  const biz = rows[0];
  if (!biz) return null;

  const trimmedReason = params.reason?.trim() || null;
  if (
    (params.status === 'rejected' || params.status === 'requires_info') &&
    !trimmedReason
  ) {
    throw new PortalValidationError(
      'Please provide a reason or instructions when rejecting or requesting additional details.',
    );
  }

  const [updated] = await db
    .update(businesses)
    .set({
      verificationStatus: params.status,
      rejectionReason: params.status === 'rejected' ? trimmedReason : null,
      infoRequestedReason: params.status === 'requires_info' ? trimmedReason : null,
      reverificationRequired: false,
      verifiedByAdminUid: params.status === 'verified' ? params.adminFirebaseUid : biz.verifiedByAdminUid,
      verifiedAt: params.status === 'verified' ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(businesses.id, biz.id))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: params.adminFirebaseUid,
    actorRole: 'admin',
    businessId: biz.id,
    entityType: 'business_verification',
    entityId: biz.id,
    action: `verification_${params.status}`,
    summary: trimmedReason
      ? `Admin set business "${biz.name}" verification status to ${params.status}: ${trimmedReason}`
      : `Admin set business "${biz.name}" verification status to ${params.status}.`,
  });

  const statusMessages: Record<BusinessVerificationStatus, { title: string; body: string }> = {
    verified: {
      title: 'Business Verified on PetOo Marketplace',
      body: `Congratulations! "${biz.name}" is now verified and eligible to publish services for pet owners.`,
    },
    rejected: {
      title: 'Business Verification Rejected',
      body: `Your application for "${biz.name}" was rejected: ${trimmedReason}`,
    },
    requires_info: {
      title: 'Additional Information Needed for Verification',
      body: `Admin requested updates for "${biz.name}": ${trimmedReason}`,
    },
    pending: {
      title: 'Business Verification Moved to Pending',
      body: `"${biz.name}" verification status was reset to pending review.`,
    },
  };

  await createPortalNotification({
    userId: biz.ownerId,
    title: statusMessages[params.status].title,
    message: statusMessages[params.status].body,
    category: 'business_verification',
    actionUrl: '/dashboard/business',
  });

  return hydrateBusinessRecord(updated);
}

export async function adminSuspendBusiness(params: {
  businessId: string;
  adminFirebaseUid: string;
  suspended: boolean;
  reason?: string | null;
}) {
  const rows = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, params.businessId))
    .limit(1);
  const biz = rows[0];
  if (!biz) return null;

  const trimmedReason = params.reason?.trim() || null;

  const [updated] = await db
    .update(businesses)
    .set({
      isSuspended: params.suspended,
      suspendedReason: params.suspended ? trimmedReason || 'Suspended by administrator' : null,
      updatedAt: new Date(),
    })
    .where(eq(businesses.id, biz.id))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: params.adminFirebaseUid,
    actorRole: 'admin',
    businessId: biz.id,
    entityType: 'business_suspension',
    entityId: biz.id,
    action: params.suspended ? 'business_suspended' : 'business_reactivated',
    summary: params.suspended
      ? `Suspended business "${biz.name}"${trimmedReason ? `: ${trimmedReason}` : ''}.`
      : `Reactivated business "${biz.name}".`,
  });

  await createPortalNotification({
    userId: biz.ownerId,
    title: params.suspended ? 'Business Listing Suspended' : 'Business Listing Reactivated',
    message: params.suspended
      ? `Your business "${biz.name}" was suspended${trimmedReason ? `: ${trimmedReason}` : '.'}`
      : `Your business "${biz.name}" has been reactivated on the PetOo Marketplace.`,
    category: 'business_verification',
    actionUrl: '/dashboard/business',
  });

  return hydrateBusinessRecord(updated);
}

export async function adminGetBusinessAuditHistory(businessId: string) {
  return db
    .select()
    .from(businessAuditLogs)
    .where(eq(businessAuditLogs.businessId, businessId))
    .orderBy(desc(businessAuditLogs.createdAt));
}

export async function adminManageBusinessCategory(
  adminFirebaseUid: string,
  input: {
    id?: string;
    name: string;
    slug?: string;
    description: string;
    imageKey?: string;
    displayOrder?: number;
    isActive?: boolean;
  },
) {
  await ensureDefaultBusinessCategories();
  const safeSlug = (input.slug || input.name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  if (!safeSlug) {
    throw new PortalValidationError('Category slug is invalid.');
  }

  if (input.id) {
    const [updated] = await db
      .update(businessCategories)
      .set({
        name: input.name.trim(),
        description: input.description.trim(),
        ...(input.imageKey ? { imageKey: input.imageKey } : {}),
        ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(businessCategories.id, input.id))
      .returning();

    if (!updated) throw new PortalNotFoundError('Category not found.');
    await appendBusinessAuditLog({
      actorFirebaseUid: adminFirebaseUid,
      actorRole: 'admin',
      entityType: 'business_category',
      entityId: updated.id,
      action: 'category_updated',
      summary: `Updated marketplace category "${updated.name}".`,
    });
    return updated;
  }

  const existing = await db
    .select()
    .from(businessCategories)
    .where(eq(businessCategories.slug, safeSlug))
    .limit(1);
  if (existing[0]) {
    throw new PortalConflictError('A category with this slug already exists.');
  }

  const [created] = await db
    .insert(businessCategories)
    .values({
      slug: safeSlug,
      name: input.name.trim(),
      description: input.description.trim(),
      imageKey: input.imageKey || 'other_pet_care',
      displayOrder: input.displayOrder ?? 20,
      isActive: input.isActive ?? true,
    })
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: adminFirebaseUid,
    actorRole: 'admin',
    entityType: 'business_category',
    entityId: created.id,
    action: 'category_created',
    summary: `Created marketplace category "${created.name}".`,
  });

  return created;
}

export async function adminListMarketplaceModerationItems() {
  const [allServices, allReviews, allBusinesses, allUsers] = await Promise.all([
    db.select().from(services).orderBy(desc(services.updatedAt)),
    db.select().from(reviews).orderBy(desc(reviews.createdAt)),
    db.select().from(businesses),
    db.select().from(users),
  ]);

  const bizMap = new Map(allBusinesses.map((b) => [b.id, b]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  const reportedServices = allServices
    .filter((s) => s.isReported)
    .map((s) => ({
      ...s,
      businessName: bizMap.get(s.businessId)?.name ?? 'Business',
    }));

  const businessReviews = allReviews
    .filter((r) => Boolean(r.businessId))
    .map((r) => ({
      ...r,
      businessName: r.businessId ? bizMap.get(r.businessId)?.name ?? 'Business' : 'Business',
      authorName: userMap.get(r.authorId)?.fullName ?? 'Pet Owner',
    }));

  return {
    reportedServices,
    reviews: businessReviews,
  };
}

export async function adminModerateService(
  serviceId: string,
  adminFirebaseUid: string,
  action: 'clear_report' | 'unpublish' | 'archive',
) {
  const rows = await db
    .select()
    .from(services)
    .where(eq(services.id, serviceId))
    .limit(1);
  const svc = rows[0];
  if (!svc) return null;

  const updates =
    action === 'clear_report'
      ? { isReported: false, reportedReason: null }
      : action === 'unpublish'
        ? { isActive: false, isReported: false }
        : { isActive: false, isArchived: true, isReported: false };

  const [updated] = await db
    .update(services)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(services.id, serviceId))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: adminFirebaseUid,
    actorRole: 'admin',
    businessId: svc.businessId,
    entityType: 'service',
    entityId: svc.id,
    action: `admin_service_${action}`,
    summary: `Admin performed "${action}" on service "${svc.name}".`,
  });

  return updated;
}

export async function adminModerateBusinessReview(
  reviewId: string,
  adminFirebaseUid: string,
  action: 'approve' | 'hide',
) {
  const rows = await db
    .select()
    .from(reviews)
    .where(eq(reviews.id, reviewId))
    .limit(1);
  const rev = rows[0];
  if (!rev) return null;

  const nextStatus = action === 'approve' ? 'published' : 'hidden';

  const [updated] = await db
    .update(reviews)
    .set({
      moderationStatus: nextStatus,
      moderatedByAdminUid: adminFirebaseUid,
      moderatedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(reviews.id, reviewId))
    .returning();

  await appendBusinessAuditLog({
    actorFirebaseUid: adminFirebaseUid,
    actorRole: 'admin',
    businessId: rev.businessId,
    entityType: 'review',
    entityId: rev.id,
    action: `review_${nextStatus}`,
    summary: `Admin set review ${rev.id} moderation status to ${nextStatus}.`,
  });

  return updated;
}

export async function adminListMarketplaceBookings(statusFilter?: string) {
  const [allBookings, allBusinesses, allServices, allUsers, allPets] = await Promise.all([
    db.select().from(bookings).orderBy(desc(bookings.createdAt)),
    db.select().from(businesses),
    db.select().from(services),
    db.select().from(users),
    db.select().from(pets),
  ]);

  const bizMap = new Map(allBusinesses.map((b) => [b.id, b]));
  const svcMap = new Map(allServices.map((s) => [s.id, s]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const petMap = new Map(allPets.map((p) => [p.id, p]));

  const filtered =
    statusFilter && statusFilter !== 'all'
      ? allBookings.filter((b) => b.status === statusFilter)
      : allBookings;

  return filtered.slice(0, 120).map((b) => ({
    ...b,
    businessName: bizMap.get(b.businessId)?.name ?? 'Business',
    serviceName: svcMap.get(b.serviceId)?.name ?? 'Service',
    customerName: userMap.get(b.customerId)?.fullName ?? 'Pet Owner',
    petName: b.petId ? petMap.get(b.petId)?.name ?? null : null,
  }));
}
