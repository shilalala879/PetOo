import { and, desc, eq, ne, or, sql } from 'drizzle-orm';
import {
  db,
  verifyDatabaseConnection,
} from './index.ts';
import {
  appointments,
  businesses,
  bookings,
  consultations,
  contactInquiries,
  notificationBroadcasts,
  notifications,
  notificationTemplates,
  pets,
  petSpecies,
  platformAuditLogs,
  platformSettings,
  services,
  species,
  userAccountHistory,
  users,
  veterinarianProfiles,
  type UserRecord,
  type UserRole,
} from './schema.ts';
import { ensureDefaultPetSpecies } from './pets.ts';
import { ensureDefaultBusinessCategories, ensureDefaultSpecies } from './seed.ts';
import {
  countActiveAdmins,
  getConfiguredAdminEmails,
  getEffectiveApprovedRolesForUser,
  isConfiguredAdminEmail,
  mergeApprovedRoles,
} from './users.ts';
import { checkStorageConnectivity, createSignedMediaUrl } from '../lib/storage.ts';
import { invalidateMaintenanceModeCache } from '../middleware/security.ts';

const SENSITIVE_META_KEY = /password|secret|token|apiKey|api_key|privateKey|authorization|cookie|credential/i;

export function sanitizeAuditMetadata(input?: Record<string, unknown>): Record<string, unknown> {
  if (!input) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_META_KEY.test(key)) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export async function recordPlatformAuditLog(params: {
  actorUserId?: string | null;
  actorFirebaseUid: string;
  actorRole: string;
  action: string;
  affectedEntity: string;
  entityId: string;
  summary: string;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    const rows = await db
      .insert(platformAuditLogs)
      .values({
        actorUserId: params.actorUserId ?? null,
        actorFirebaseUid: params.actorFirebaseUid,
        actorRole: params.actorRole,
        action: params.action,
        affectedEntity: params.affectedEntity,
        entityId: params.entityId,
        summary: params.summary.slice(0, 600),
        requestId: params.requestId ?? null,
        metadata: sanitizeAuditMetadata(params.metadata),
      })
      .returning();
    return rows[0] ?? null;
  } catch (err) {
    console.error('Non-fatal platform audit log write failure:', err);
    return null;
  }
}

export const DEFAULT_PLATFORM_SETTINGS: Array<{
  settingKey: string;
  settingValue: Record<string, unknown>;
  description: string;
}> = [
  {
    settingKey: 'app_branding',
    settingValue: {
      appName: 'PetOo',
      tagline: 'One Platform. Every Pet. Smarter Care.',
      supportEmail: 'support@petoo.app',
      logoStoragePath: null,
    },
    description: 'Platform name, tagline, support email, and custom logo asset.',
  },
  {
    settingKey: 'maintenance_mode',
    settingValue: {
      enabled: false,
      message: 'PetOo is undergoing scheduled maintenance. Please check back shortly.',
      updatedAt: null,
    },
    description: 'Maintenance mode toggle and public maintenance banner notice.',
  },
  {
    settingKey: 'notification_config',
    settingValue: {
      announcementsEnabled: true,
      careRemindersEnabled: true,
      vetVerificationAlertsEnabled: true,
      businessVerificationAlertsEnabled: true,
      defaultCategory: 'announcement',
    },
    description: 'Platform-wide notification and announcement delivery toggles.',
  },
  {
    settingKey: 'platform_config',
    settingValue: {
      allowCustomPetSpecies: true,
      allowPublicRegistration: true,
      requireVetVerificationBeforePractice: true,
      requireBusinessVerificationBeforeListing: true,
      defaultCurrency: 'INR',
    },
    description: 'Core platform operational policies and defaults.',
  },
];

let settingsSeeded = false;
export async function ensureDefaultPlatformSettings(): Promise<void> {
  if (settingsSeeded) return;
  try {
    await db
      .insert(platformSettings)
      .values(
        DEFAULT_PLATFORM_SETTINGS.map((item) => ({
          settingKey: item.settingKey,
          settingValue: item.settingValue,
          description: item.description,
        })),
      )
      .onConflictDoNothing({ target: platformSettings.settingKey });
    settingsSeeded = true;
  } catch (error) {
    console.error('Failed to ensure default platform settings:', error);
  }
}

const DEFAULT_NOTIFICATION_TEMPLATES = [
  {
    slug: 'scheduled-maintenance-notice',
    name: 'Scheduled Maintenance Notice',
    titleTemplate: 'Planned PetOo Platform Maintenance',
    messageTemplate:
      'PetOo will perform a brief infrastructure upgrade soon. All pet health records and bookings remain safely stored.',
    category: 'maintenance',
    defaultTargetScope: 'all',
    defaultTargetRole: null,
  },
  {
    slug: 'vet-credential-reminder',
    name: 'Veterinarian Credential Completion',
    titleTemplate: 'Complete Your Veterinarian Verification',
    messageTemplate:
      'Upload your veterinary degree and clinic license documents in the Veterinarian Portal to unlock full clinical access.',
    category: 'verification',
    defaultTargetScope: 'role',
    defaultTargetRole: 'veterinarian',
  },
  {
    slug: 'business-marketplace-guidelines',
    name: 'Business Marketplace Quality Update',
    titleTemplate: 'PetOo Marketplace Service Quality Reminder',
    messageTemplate:
      'Please keep service availability rules and multi-species care notes up to date so pet owners can book smoothly.',
    category: 'marketplace',
    defaultTargetScope: 'role',
    defaultTargetRole: 'business_owner',
  },
  {
    slug: 'multi-species-wellness-check',
    name: 'Seasonal Multi-Species Care Reminder',
    titleTemplate: 'Seasonal Wellness & Care Check',
    messageTemplate:
      'Review vaccination schedules, nutrition notes, and habitat checks in your Smart Care Planner this week.',
    category: 'care',
    defaultTargetScope: 'role',
    defaultTargetRole: 'pet_owner',
  },
];

let templatesSeeded = false;
export async function ensureDefaultNotificationTemplates(): Promise<void> {
  if (templatesSeeded) return;
  try {
    await db
      .insert(notificationTemplates)
      .values(
        DEFAULT_NOTIFICATION_TEMPLATES.map((t) => ({
          slug: t.slug,
          name: t.name,
          titleTemplate: t.titleTemplate,
          messageTemplate: t.messageTemplate,
          category: t.category,
          defaultTargetScope: t.defaultTargetScope,
          defaultTargetRole: t.defaultTargetRole,
          isActive: true,
        })),
      )
      .onConflictDoNothing({ target: notificationTemplates.slug });
    templatesSeeded = true;
  } catch (error) {
    console.error('Failed to ensure default notification templates:', error);
  }
}

// ============================================================================
// SAFE ADMIN BOOTSTRAP CLAIM (ONLY WHEN NO ACTIVE ADMIN EXISTS OR ENV MATCHES)
// ============================================================================

export async function claimBootstrapAdmin(
  user: UserRecord,
  requestId?: string | null,
): Promise<{ promoted: boolean; reason: string; user: UserRecord }> {
  if (user.role === 'admin' && user.accountStatus === 'active') {
    return { promoted: false, reason: 'Already an active administrator.', user };
  }
  if (!user.emailVerified) {
    throw new Error('Verified email address is required before claiming administrator privileges.');
  }

  const configuredAdmins = getConfiguredAdminEmails();
  const emailMatches = isConfiguredAdminEmail(user.email);
  const activeAdminCount = await countActiveAdmins();

  const canClaim =
    emailMatches || (configuredAdmins.length === 0 && activeAdminCount === 0);

  if (!canClaim) {
    throw new Error(
      'Administrator privileges can only be assigned by an existing administrator or via ADMIN_EMAIL configuration.',
    );
  }

  const existingApprovedRoles = await getEffectiveApprovedRolesForUser(user);
  const nextApprovedRoles = mergeApprovedRoles(existingApprovedRoles, 'admin', [], true);

  const [updated] = await db
    .update(users)
    .set({
      role: 'admin',
      approvedRoles: nextApprovedRoles,
      accountStatus: 'active',
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id))
    .returning();

  await db.insert(userAccountHistory).values({
    targetUserId: user.id,
    actorUserId: user.id,
    actorFirebaseUid: user.firebaseUid,
    actorRole: 'admin',
    previousRole: user.role,
    newRole: 'admin',
    previousStatus: user.accountStatus,
    newStatus: 'active',
    reason: emailMatches
      ? 'Bootstrap via configured ADMIN_EMAIL'
      : 'First-run administrator bootstrap (no active admin existed)',
    requestId: requestId ?? null,
  });

  await recordPlatformAuditLog({
    actorUserId: user.id,
    actorFirebaseUid: user.firebaseUid,
    actorRole: 'admin',
    action: 'admin_bootstrap_claimed',
    affectedEntity: 'user',
    entityId: user.id,
    summary: `${user.email} activated administrator privileges via bootstrap.`,
    requestId,
  });

  return { promoted: true, reason: 'Administrator access activated.', user: updated };
}

// ============================================================================
// ADMIN OVERVIEW (100% REAL POSTGRESQL COUNTS)
// ============================================================================

export async function getAdminFullOverview() {
  await Promise.all([
    ensureDefaultSpecies(),
    ensureDefaultPetSpecies(),
    ensureDefaultBusinessCategories(),
    ensureDefaultPlatformSettings(),
  ]);

  const [
    allUsers,
    allPets,
    allVetProfiles,
    allBusinesses,
    allServices,
    allAppointments,
    allBookings,
    allSpecies,
    allPetSpecies,
    allInquiries,
    recentAuditRows,
    recentBroadcastRows,
  ] = await Promise.all([
    db.select().from(users),
    db.select({ id: pets.id, category: pets.category, species: pets.species, createdAt: pets.createdAt }).from(pets),
    db.select({ id: veterinarianProfiles.id, verificationStatus: veterinarianProfiles.verificationStatus }).from(veterinarianProfiles),
    db.select({ id: businesses.id, verificationStatus: businesses.verificationStatus, isSuspended: businesses.isSuspended }).from(businesses),
    db.select({ id: services.id, isActive: services.isActive, isArchived: services.isArchived, isReported: services.isReported }).from(services),
    db.select({ id: appointments.id, status: appointments.status }).from(appointments),
    db.select({ id: bookings.id, status: bookings.status }).from(bookings),
    db.select({ id: species.id, isActive: species.isActive }).from(species),
    db.select({ id: petSpecies.id, isActive: petSpecies.isActive }).from(petSpecies),
    db.select({ id: contactInquiries.id }).from(contactInquiries),
    db.select().from(platformAuditLogs).orderBy(desc(platformAuditLogs.createdAt)).limit(10),
    db.select({ id: notificationBroadcasts.id }).from(notificationBroadcasts),
  ]);

  const roleCounts: Record<UserRole, number> = {
    pet_owner: 0,
    veterinarian: 0,
    business_owner: 0,
    admin: 0,
  };
  let activeUsersCount = 0;
  let suspendedUsersCount = 0;
  for (const u of allUsers) {
    roleCounts[u.role] = (roleCounts[u.role] ?? 0) + 1;
    if (u.accountStatus === 'suspended') suspendedUsersCount += 1;
    if (u.accountStatus === 'active') activeUsersCount += 1;
  }

  const pendingVetVerifications = allVetProfiles.filter(
    (v) => v.verificationStatus === 'pending' || v.verificationStatus === 'requires_info',
  ).length;
  const verifiedVetsCount = allVetProfiles.filter(
    (v) => v.verificationStatus === 'verified',
  ).length;

  const pendingBusinessVerifications = allBusinesses.filter(
    (b) => b.verificationStatus === 'pending' || b.verificationStatus === 'requires_info',
  ).length;
  const verifiedBusinessesCount = allBusinesses.filter(
    (b) => b.verificationStatus === 'verified' && !b.isSuspended,
  ).length;

  const publishedServicesCount = allServices.filter(
    (s) => s.isActive && !s.isArchived,
  ).length;
  const reportedServicesCount = allServices.filter((s) => s.isReported).length;

  const petCategoryMap = new Map<string, number>();
  for (const p of allPets) {
    const key = p.category || 'Other';
    petCategoryMap.set(key, (petCategoryMap.get(key) ?? 0) + 1);
  }

  const speciesBreakdown = Array.from(petCategoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const totalUsers = allUsers.length;
  const roleDistribution = (['pet_owner', 'veterinarian', 'business_owner', 'admin'] as UserRole[]).map(
    (role) => ({
      role,
      count: roleCounts[role],
      percentage: totalUsers > 0 ? Math.round((roleCounts[role] / totalUsers) * 100) : 0,
    }),
  );

  return {
    metrics: {
      totalUsers,
      activeUsersCount,
      suspendedUsersCount,
      petOwnersCount: roleCounts.pet_owner,
      veterinariansCount: roleCounts.veterinarian,
      businessesCount: roleCounts.business_owner,
      adminsCount: roleCounts.admin,
      registeredPetsCount: allPets.length,
      vetAppointmentsCount: allAppointments.length,
      marketplaceBookingsCount: allBookings.length,
      totalAppointments: allAppointments.length + allBookings.length,
      pendingVetVerifications,
      verifiedVetsCount,
      pendingBusinessVerifications,
      verifiedBusinessesCount,
      marketplaceServicesCount: allServices.length,
      publishedServicesCount,
      reportedServicesCount,
      activeSpeciesCount: allSpecies.filter((s) => s.isActive).length,
      totalSpeciesCatalogCount: allPetSpecies.length,
      totalInquiries: allInquiries.length,
      totalBroadcastsSent: recentBroadcastRows.length,
    },
    roleDistribution,
    speciesBreakdown,
    recentActivity: recentAuditRows.map((log) => ({
      id: log.id,
      actorFirebaseUid: log.actorFirebaseUid,
      actorRole: log.actorRole,
      action: log.action,
      affectedEntity: log.affectedEntity,
      entityId: log.entityId,
      summary: log.summary,
      requestId: log.requestId,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}

// ============================================================================
// USER MANAGEMENT (SEARCH, FILTER, DETAIL, ACCOUNT HISTORY)
// ============================================================================

export async function adminSearchUsers(filters?: {
  search?: string;
  role?: string;
  status?: string;
}) {
  const allRows = await db
    .select()
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(500);

  const searchQ = filters?.search?.trim().toLowerCase() ?? '';
  const roleFilter = filters?.role && filters.role !== 'all' ? filters.role : null;
  const statusFilter = filters?.status && filters.status !== 'all' ? filters.status : null;

  const filtered = allRows.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (statusFilter && u.accountStatus !== statusFilter) return false;
    if (searchQ) {
      const hay = `${u.fullName} ${u.email} ${u.firebaseUid} ${u.phone ?? ''}`.toLowerCase();
      if (!hay.includes(searchQ)) return false;
    }
    return true;
  });

  return filtered.map((u) => ({
    ...u,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  }));
}

export async function adminGetUserDetail(userId: string) {
  const userRows = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const user = userRows[0];
  if (!user) return null;

  const [
    userPets,
    userAppointments,
    userBookings,
    vetRows,
    bizRows,
    historyRows,
    userNotifs,
  ] = await Promise.all([
    db
      .select({
        id: pets.id,
        name: pets.name,
        category: pets.category,
        species: pets.species,
        petStatus: pets.petStatus,
      })
      .from(pets)
      .where(eq(pets.ownerFirebaseUid, user.firebaseUid)),
    db
      .select({ id: appointments.id, status: appointments.status })
      .from(appointments)
      .where(eq(appointments.ownerFirebaseUid, user.firebaseUid)),
    db
      .select({ id: bookings.id, status: bookings.status })
      .from(bookings)
      .where(eq(bookings.customerId, user.id)),
    db
      .select()
      .from(veterinarianProfiles)
      .where(eq(veterinarianProfiles.userId, user.id))
      .limit(1),
    db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, user.id))
      .limit(1),
    db
      .select()
      .from(userAccountHistory)
      .where(eq(userAccountHistory.targetUserId, user.id))
      .orderBy(desc(userAccountHistory.createdAt))
      .limit(30),
    db
      .select({ id: notifications.id, isRead: notifications.isRead })
      .from(notifications)
      .where(eq(notifications.userId, user.id)),
  ]);

  return {
    user: {
      ...user,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    },
    activitySummary: {
      petsCount: userPets.length,
      pets: userPets.slice(0, 8),
      appointmentsCount: userAppointments.length,
      marketplaceBookingsCount: userBookings.length,
      unreadNotificationsCount: userNotifs.filter((n) => !n.isRead).length,
      veterinarianProfile: vetRows[0]
        ? {
            id: vetRows[0].id,
            clinicName: vetRows[0].clinicName,
            specialization: vetRows[0].specialization,
            verificationStatus: vetRows[0].verificationStatus,
          }
        : null,
      businessProfile: bizRows[0]
        ? {
            id: bizRows[0].id,
            name: bizRows[0].name,
            businessType: bizRows[0].businessType,
            verificationStatus: bizRows[0].verificationStatus,
            isSuspended: bizRows[0].isSuspended,
          }
        : null,
    },
    statusHistory: historyRows.map((h) => ({
      id: h.id,
      actorFirebaseUid: h.actorFirebaseUid,
      actorRole: h.actorRole,
      previousRole: h.previousRole,
      newRole: h.newRole,
      previousStatus: h.previousStatus,
      newStatus: h.newStatus,
      reason: h.reason,
      requestId: h.requestId,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

// ============================================================================
// SPECIES & PET CATALOG MANAGEMENT
// ============================================================================

async function serializePlatformSpeciesRow(row: typeof species.$inferSelect, petCount: number) {
  const schemaObj = (row.metadataSchema ?? {}) as Record<string, unknown>;
  const imageStoragePath =
    typeof schemaObj['imageStoragePath'] === 'string'
      ? schemaObj['imageStoragePath']
      : null;
  let imageUrl: string | null = null;
  if (imageStoragePath) {
    try {
      imageUrl = await createSignedMediaUrl(imageStoragePath);
    } catch {
      imageUrl = null;
    }
  }
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    careDomain: row.careDomain,
    description: row.description,
    isActive: row.isActive,
    metadataSchema: row.metadataSchema,
    imageStoragePath,
    imageUrl,
    registeredPetsCount: petCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function adminListSpeciesAndCatalog() {
  await Promise.all([ensureDefaultSpecies(), ensureDefaultPetSpecies()]);

  const [speciesRows, petSpeciesRows, allPets] = await Promise.all([
    db.select().from(species).orderBy(species.id),
    db
      .select()
      .from(petSpecies)
      .orderBy(petSpecies.isCustom, petSpecies.category, petSpecies.speciesName),
    db.select({ speciesId: pets.speciesId, species: pets.species, category: pets.category }).from(pets),
  ]);

  const countBySpeciesId = new Map<number, number>();
  const countBySpeciesName = new Map<string, number>();
  for (const p of allPets) {
    if (p.speciesId) {
      countBySpeciesId.set(p.speciesId, (countBySpeciesId.get(p.speciesId) ?? 0) + 1);
    }
    const nameKey = `${(p.category || '').toLowerCase()}::${(p.species || '').toLowerCase()}`;
    countBySpeciesName.set(nameKey, (countBySpeciesName.get(nameKey) ?? 0) + 1);
  }

  const serializedSpecies = await Promise.all(
    speciesRows.map((row) =>
      serializePlatformSpeciesRow(row, countBySpeciesId.get(row.id) ?? 0),
    ),
  );

  const catalog = petSpeciesRows.map((ps) => ({
    ...ps,
    registeredPetsCount:
      countBySpeciesName.get(
        `${ps.category.toLowerCase()}::${ps.speciesName.toLowerCase()}`,
      ) ?? 0,
    createdAt: ps.createdAt.toISOString(),
  }));

  return {
    species: serializedSpecies,
    petSpeciesCatalog: catalog,
  };
}

export async function adminUpdatePlatformSpecies(
  speciesId: number,
  updates: {
    name?: string;
    category?: string;
    careDomain?: string;
    description?: string;
    isActive?: boolean;
    imageStoragePath?: string | null;
  },
) {
  const existingRows = await db
    .select()
    .from(species)
    .where(eq(species.id, speciesId))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) return null;

  const currentMeta = { ...(existing.metadataSchema ?? {}) };
  if (updates.imageStoragePath !== undefined) {
    if (updates.imageStoragePath) {
      currentMeta['imageStoragePath'] = updates.imageStoragePath;
    } else {
      delete currentMeta['imageStoragePath'];
    }
  }

  const [updated] = await db
    .update(species)
    .set({
      ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
      ...(updates.category !== undefined ? { category: updates.category.trim() } : {}),
      ...(updates.careDomain !== undefined ? { careDomain: updates.careDomain.trim() } : {}),
      ...(updates.description !== undefined ? { description: updates.description.trim() } : {}),
      ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
      metadataSchema: currentMeta,
      updatedAt: new Date(),
    })
    .where(eq(species.id, speciesId))
    .returning();

  const petRows = await db
    .select({ id: pets.id })
    .from(pets)
    .where(eq(pets.speciesId, speciesId));

  return serializePlatformSpeciesRow(updated, petRows.length);
}

export async function adminCreateOrUpdatePetSpecies(input: {
  id?: string;
  category: string;
  speciesName: string;
  defaultBreeds: string[];
  careHints?: {
    supportsMicrochip: boolean;
    supportsSterilization: boolean;
    weightUnit: string;
    activityLabel: string;
    habitatHint?: string;
  };
  isActive?: boolean;
}) {
  await ensureDefaultPetSpecies();
  const cleanedBreeds = Array.from(
    new Set(input.defaultBreeds.map((b) => b.trim()).filter(Boolean)),
  ).slice(0, 30);

  if (input.id) {
    const existing = await db
      .select()
      .from(petSpecies)
      .where(eq(petSpecies.id, input.id))
      .limit(1);
    if (!existing[0]) return null;

    const [updated] = await db
      .update(petSpecies)
      .set({
        category: input.category.trim(),
        speciesName: input.speciesName.trim(),
        defaultBreeds: cleanedBreeds,
        ...(input.careHints ? { careHints: input.careHints } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      })
      .where(eq(petSpecies.id, input.id))
      .returning();

    return {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  const [created] = await db
    .insert(petSpecies)
    .values({
      category: input.category.trim(),
      speciesName: input.speciesName.trim(),
      defaultBreeds: cleanedBreeds,
      careHints: input.careHints ?? {
        supportsMicrochip: true,
        supportsSterilization: true,
        weightUnit: 'kg',
        activityLabel: 'Activity Level',
      },
      isCustom: false,
      isActive: input.isActive ?? true,
    })
    .returning();

  return {
    ...created,
    createdAt: created.createdAt.toISOString(),
  };
}

// ============================================================================
// PLATFORM ANALYTICS (REAL DB TIME SERIES & BREAKDOWNS)
// ============================================================================

export type AnalyticsRange = '7d' | '30d' | '90d' | 'all';

function getRangeCutoff(range: AnalyticsRange): Date | null {
  const now = new Date();
  if (range === '7d') return new Date(now.getTime() - 7 * 86400_000);
  if (range === '30d') return new Date(now.getTime() - 30 * 86400_000);
  if (range === '90d') return new Date(now.getTime() - 90 * 86400_000);
  return null;
}

function getBucketKey(d: Date, range: AnalyticsRange): string {
  const iso = d.toISOString();
  if (range === '7d' || range === '30d') {
    return iso.slice(0, 10); // YYYY-MM-DD
  }
  if (range === '90d') {
    // ISO week start Monday YYYY-MM-DD
    const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const day = copy.getUTCDay() || 7;
    copy.setUTCDate(copy.getUTCDate() - (day - 1));
    return copy.toISOString().slice(0, 10);
  }
  return iso.slice(0, 7); // YYYY-MM
}

function buildBucketLabels(range: AnalyticsRange, dates: Date[]): string[] {
  const now = new Date();
  if (range === '7d' || range === '30d') {
    const days = range === '7d' ? 7 : 30;
    const labels: string[] = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const dt = new Date(now.getTime() - i * 86400_000);
      labels.push(dt.toISOString().slice(0, 10));
    }
    return labels;
  }

  const keys = new Set<string>();
  for (const d of dates) {
    keys.add(getBucketKey(d, range));
  }
  keys.add(getBucketKey(now, range));
  return Array.from(keys).sort();
}

export async function getAdminPlatformAnalytics(range: AnalyticsRange = '30d') {
  const cutoff = getRangeCutoff(range);

  const [
    allUsers,
    allPets,
    allAppointments,
    allConsultations,
    allVetProfiles,
    allBusinesses,
    allServices,
    allBookings,
  ] = await Promise.all([
    db.select({ id: users.id, role: users.role, accountStatus: users.accountStatus, createdAt: users.createdAt }).from(users),
    db.select({ id: pets.id, category: pets.category, createdAt: pets.createdAt }).from(pets),
    db.select({ id: appointments.id, status: appointments.status, createdAt: appointments.createdAt }).from(appointments),
    db.select({ id: consultations.id, createdAt: consultations.createdAt }).from(consultations),
    db.select({ id: veterinarianProfiles.id, verificationStatus: veterinarianProfiles.verificationStatus, city: veterinarianProfiles.city }).from(veterinarianProfiles),
    db.select({ id: businesses.id, verificationStatus: businesses.verificationStatus, isSuspended: businesses.isSuspended, businessType: businesses.businessType }).from(businesses),
    db.select({ id: services.id, title: services.name, category: services.category, isActive: services.isActive, isArchived: services.isArchived }).from(services),
    db.select({ id: bookings.id, serviceId: bookings.serviceId, status: bookings.status, priceCents: bookings.totalPriceCents, paymentStatus: bookings.paymentStatus, createdAt: bookings.createdAt }).from(bookings),
  ]);

  const inRange = (dt: Date) => !cutoff || dt >= cutoff;

  const usersInRange = allUsers.filter((u) => inRange(u.createdAt));
  const petsInRange = allPets.filter((p) => inRange(p.createdAt));
  const apptsInRange = allAppointments.filter((a) => inRange(a.createdAt));
  const bookingsInRange = allBookings.filter((b) => inRange(b.createdAt));

  const bucketLabels = buildBucketLabels(range, [
    ...usersInRange.map((u) => u.createdAt),
    ...petsInRange.map((p) => p.createdAt),
    ...apptsInRange.map((a) => a.createdAt),
    ...bookingsInRange.map((b) => b.createdAt),
  ]);

  const userBucketCounts = new Map<string, number>();
  const petBucketCounts = new Map<string, number>();
  const apptBucketCounts = new Map<string, number>();
  const bookingBucketCounts = new Map<string, number>();

  for (const u of usersInRange) {
    const k = getBucketKey(u.createdAt, range);
    userBucketCounts.set(k, (userBucketCounts.get(k) ?? 0) + 1);
  }
  for (const p of petsInRange) {
    const k = getBucketKey(p.createdAt, range);
    petBucketCounts.set(k, (petBucketCounts.get(k) ?? 0) + 1);
  }
  for (const a of apptsInRange) {
    const k = getBucketKey(a.createdAt, range);
    apptBucketCounts.set(k, (apptBucketCounts.get(k) ?? 0) + 1);
  }
  for (const b of bookingsInRange) {
    const k = getBucketKey(b.createdAt, range);
    bookingBucketCounts.set(k, (bookingBucketCounts.get(k) ?? 0) + 1);
  }

  const timeSeries = bucketLabels.map((label) => ({
    period: label,
    userRegistrations: userBucketCounts.get(label) ?? 0,
    petRegistrations: petBucketCounts.get(label) ?? 0,
    vetAppointments: apptBucketCounts.get(label) ?? 0,
    marketplaceBookings: bookingBucketCounts.get(label) ?? 0,
  }));

  const serviceById = new Map(allServices.map((s) => [s.id, s]));
  const serviceBookingsMap = new Map<
    string,
    { serviceId: string; title: string; category: string; bookingsCount: number; completedCount: number }
  >();

  for (const s of allServices.filter((svc) => !svc.isArchived)) {
    serviceBookingsMap.set(s.id, {
      serviceId: s.id,
      title: s.title,
      category: s.category,
      bookingsCount: 0,
      completedCount: 0,
    });
  }
  for (const b of bookingsInRange) {
    const svc = serviceById.get(b.serviceId);
    const entry = serviceBookingsMap.get(b.serviceId) ?? {
      serviceId: b.serviceId,
      title: svc?.title ?? 'Marketplace Service',
      category: svc?.category ?? 'Other',
      bookingsCount: 0,
      completedCount: 0,
    };
    entry.bookingsCount += 1;
    if (b.status === 'completed') entry.completedCount += 1;
    serviceBookingsMap.set(b.serviceId, entry);
  }

  const servicePopularity = Array.from(serviceBookingsMap.values())
    .sort((a, b) => b.bookingsCount - a.bookingsCount)
    .slice(0, 8);

  const roleCounts: Record<UserRole, number> = {
    pet_owner: 0,
    veterinarian: 0,
    business_owner: 0,
    admin: 0,
  };
  for (const u of allUsers) {
    roleCounts[u.role] = (roleCounts[u.role] ?? 0) + 1;
  }

  const speciesMap = new Map<string, number>();
  for (const p of allPets) {
    const k = p.category || 'Other';
    speciesMap.set(k, (speciesMap.get(k) ?? 0) + 1);
  }

  const paidBookingsCount = bookingsInRange.filter((b) => b.paymentStatus === 'paid').length;
  const bookingGrossValueCents = bookingsInRange
    .filter((b) => b.status === 'completed' || b.status === 'confirmed')
    .reduce((acc, b) => acc + (b.priceCents ?? 0), 0);

  return {
    range,
    generatedAt: new Date().toISOString(),
    summary: {
      newUsersInRange: usersInRange.length,
      newPetsInRange: petsInRange.length,
      vetAppointmentsInRange: apptsInRange.length,
      marketplaceBookingsInRange: bookingsInRange.length,
      consultationsInRange: allConsultations.filter((c) => inRange(c.createdAt)).length,
      totalUsersAllTime: allUsers.length,
      totalPetsAllTime: allPets.length,
    },
    timeSeries,
    roleDistribution: (['pet_owner', 'veterinarian', 'business_owner', 'admin'] as UserRole[]).map(
      (role) => ({
        role,
        count: roleCounts[role],
        percentage: allUsers.length > 0 ? Math.round((roleCounts[role] / allUsers.length) * 100) : 0,
      }),
    ),
    speciesDistribution: Array.from(speciesMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    vetActivity: {
      totalProfiles: allVetProfiles.length,
      verifiedCount: allVetProfiles.filter((v) => v.verificationStatus === 'verified').length,
      pendingCount: allVetProfiles.filter(
        (v) => v.verificationStatus === 'pending' || v.verificationStatus === 'requires_info',
      ).length,
      appointmentsInRange: apptsInRange.length,
      completedAppointmentsInRange: apptsInRange.filter((a) => a.status === 'completed').length,
      consultationsInRange: allConsultations.filter((c) => inRange(c.createdAt)).length,
    },
    businessActivity: {
      totalBusinesses: allBusinesses.length,
      verifiedActiveCount: allBusinesses.filter(
        (b) => b.verificationStatus === 'verified' && !b.isSuspended,
      ).length,
      pendingCount: allBusinesses.filter(
        (b) => b.verificationStatus === 'pending' || b.verificationStatus === 'requires_info',
      ).length,
      activeServicesCount: allServices.filter((s) => s.isActive && !s.isArchived).length,
      bookingsInRange: bookingsInRange.length,
      completedBookingsInRange: bookingsInRange.filter((b) => b.status === 'completed').length,
      confirmedOrCompletedGrossCents:
        bookingsInRange.length > 0 ? bookingGrossValueCents : null,
      paidSettlementCount: paidBookingsCount,
    },
    servicePopularity,
    dataNotes: [
      'All counts are queried directly from PostgreSQL without placeholder values.',
      allPets.length === 0
        ? '0 pets synced in PostgreSQL yet (owner pet sync runs when pet owners open Pet Management / AI Assistant).'
        : `Tracking ${allPets.length} synced companion profiles in PostgreSQL.`,
      paidBookingsCount === 0
        ? 'Online payment gateway settlement is not active; confirmed/completed booking totals reflect quoted service fees only.'
        : `${paidBookingsCount} bookings marked paid in range.`,
    ],
  };
}

// ============================================================================
// NOTIFICATIONS & ANNOUNCEMENTS (TEMPLATES + TARGETED BROADCASTS)
// ============================================================================

export async function adminListNotificationTemplates() {
  await ensureDefaultNotificationTemplates();
  const rows = await db
    .select()
    .from(notificationTemplates)
    .orderBy(desc(notificationTemplates.updatedAt));
  return rows.map((t) => ({
    ...t,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }));
}

export async function adminSaveNotificationTemplate(
  actor: { firebaseUid: string; userId: string; role: string; requestId?: string | null },
  input: {
    id?: string;
    slug?: string;
    name: string;
    titleTemplate: string;
    messageTemplate: string;
    category: string;
    defaultTargetScope: 'all' | 'role' | 'users';
    defaultTargetRole?: UserRole | null;
    isActive?: boolean;
  },
) {
  await ensureDefaultNotificationTemplates();
  const computedSlug =
    input.slug?.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') ||
    input.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) ||
    `template-${Date.now()}`;

  if (input.id) {
    const [updated] = await db
      .update(notificationTemplates)
      .set({
        name: input.name.trim(),
        titleTemplate: input.titleTemplate.trim(),
        messageTemplate: input.messageTemplate.trim(),
        category: input.category.trim(),
        defaultTargetScope: input.defaultTargetScope,
        defaultTargetRole: input.defaultTargetRole ?? null,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(notificationTemplates.id, input.id))
      .returning();
    if (!updated) return null;

    await recordPlatformAuditLog({
      actorUserId: actor.userId,
      actorFirebaseUid: actor.firebaseUid,
      actorRole: actor.role,
      action: 'notification_template_updated',
      affectedEntity: 'notification_template',
      entityId: updated.id,
      summary: `Updated notification template "${updated.name}".`,
      requestId: actor.requestId,
    });

    return {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  const [created] = await db
    .insert(notificationTemplates)
    .values({
      slug: computedSlug,
      name: input.name.trim(),
      titleTemplate: input.titleTemplate.trim(),
      messageTemplate: input.messageTemplate.trim(),
      category: input.category.trim(),
      defaultTargetScope: input.defaultTargetScope,
      defaultTargetRole: input.defaultTargetRole ?? null,
      isActive: input.isActive ?? true,
      createdByUid: actor.firebaseUid,
    })
    .returning();

  await recordPlatformAuditLog({
    actorUserId: actor.userId,
    actorFirebaseUid: actor.firebaseUid,
    actorRole: actor.role,
    action: 'notification_template_created',
    affectedEntity: 'notification_template',
    entityId: created.id,
    summary: `Created notification template "${created.name}".`,
    requestId: actor.requestId,
  });

  return {
    ...created,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function adminSendNotificationBroadcast(
  actor: { userId: string; firebaseUid: string; role: string; requestId?: string | null },
  input: {
    templateId?: string | null;
    title: string;
    message: string;
    category: string;
    actionUrl?: string | null;
    targetScope: 'all' | 'role' | 'users';
    targetRole?: UserRole | null;
    targetUserIds?: string[];
  },
) {
  let recipients: UserRecord[] = [];
  if (input.targetScope === 'all') {
    recipients = await db
      .select()
      .from(users)
      .where(ne(users.accountStatus, 'suspended'));
  } else if (input.targetScope === 'role' && input.targetRole) {
    recipients = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.role, input.targetRole),
          ne(users.accountStatus, 'suspended'),
        ),
      );
  } else if (input.targetScope === 'users' && input.targetUserIds && input.targetUserIds.length > 0) {
    const idConditions = input.targetUserIds.slice(0, 200).map((uid) => eq(users.id, uid));
    recipients = await db
      .select()
      .from(users)
      .where(idConditions.length === 1 ? idConditions[0] : or(...idConditions));
  }

  let deliveredCount = 0;
  if (recipients.length > 0) {
    await db.insert(notifications).values(
      recipients.map((u) => ({
        userId: u.id,
        title: input.title.trim().slice(0, 140),
        message: input.message.trim().slice(0, 500),
        category: input.category.trim().slice(0, 60),
        isRead: false,
        actionUrl: input.actionUrl?.trim() || '/dashboard',
      })),
    );
    deliveredCount = recipients.length;
  }

  const deliveryStatus =
    recipients.length === 0
      ? 'empty'
      : deliveredCount === recipients.length
        ? 'sent'
        : 'partial';

  const [broadcast] = await db
    .insert(notificationBroadcasts)
    .values({
      templateId: input.templateId ?? null,
      title: input.title.trim().slice(0, 140),
      message: input.message.trim().slice(0, 1000),
      category: input.category.trim().slice(0, 60),
      actionUrl: input.actionUrl?.trim() || null,
      targetScope: input.targetScope,
      targetRole: input.targetScope === 'role' ? input.targetRole ?? null : null,
      targetUserIds: input.targetScope === 'users' ? input.targetUserIds ?? [] : [],
      recipientCount: recipients.length,
      deliveredCount,
      deliveryStatus,
      createdByUserId: actor.userId,
      createdByUid: actor.firebaseUid,
    })
    .returning();

  await recordPlatformAuditLog({
    actorUserId: actor.userId,
    actorFirebaseUid: actor.firebaseUid,
    actorRole: actor.role,
    action: 'notification_broadcast_sent',
    affectedEntity: 'notification_broadcast',
    entityId: broadcast.id,
    summary: `Sent "${broadcast.title}" to ${deliveredCount} user(s) (scope=${broadcast.targetScope}${
      broadcast.targetRole ? `:${broadcast.targetRole}` : ''
    }).`,
    requestId: actor.requestId,
    metadata: {
      targetScope: broadcast.targetScope,
      targetRole: broadcast.targetRole,
      deliveredCount,
    },
  });

  return {
    ...broadcast,
    createdAt: broadcast.createdAt.toISOString(),
  };
}

export async function adminListNotificationBroadcasts() {
  const rows = await db
    .select()
    .from(notificationBroadcasts)
    .orderBy(desc(notificationBroadcasts.createdAt))
    .limit(50);

  return rows.map((b) => ({
    ...b,
    createdAt: b.createdAt.toISOString(),
  }));
}

// ============================================================================
// IMMUTABLE PLATFORM AUDIT LOGS VIEWER
// ============================================================================

export async function adminListPlatformAuditLogs(filters?: {
  action?: string;
  entity?: string;
  search?: string;
  limit?: number;
}) {
  const rows = await db
    .select()
    .from(platformAuditLogs)
    .orderBy(desc(platformAuditLogs.createdAt))
    .limit(Math.min(Math.max(filters?.limit ?? 150, 1), 300));

  const actionFilter = filters?.action && filters.action !== 'all' ? filters.action : null;
  const entityFilter = filters?.entity && filters.entity !== 'all' ? filters.entity : null;
  const searchQ = filters?.search?.trim().toLowerCase() ?? '';

  return rows
    .filter((r) => {
      if (actionFilter && r.action !== actionFilter) return false;
      if (entityFilter && r.affectedEntity !== entityFilter) return false;
      if (searchQ) {
        const hay = `${r.action} ${r.affectedEntity} ${r.entityId} ${r.summary} ${r.actorFirebaseUid} ${r.requestId ?? ''}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    })
    .map((r) => ({
      id: r.id,
      actorUserId: r.actorUserId,
      actorFirebaseUid: r.actorFirebaseUid,
      actorRole: r.actorRole,
      action: r.action,
      affectedEntity: r.affectedEntity,
      entityId: r.entityId,
      summary: r.summary,
      requestId: r.requestId,
      metadata: r.metadata,
      createdAt: r.createdAt.toISOString(),
    }));
}

// ============================================================================
// PLATFORM SETTINGS, BRANDING, MAINTENANCE MODE & SYSTEM HEALTH
// ============================================================================

export async function getPublicPlatformConfig() {
  await ensureDefaultPlatformSettings();
  const rows = await db.select().from(platformSettings);
  const byKey = new Map(rows.map((r) => [r.settingKey, r.settingValue]));

  const branding = (byKey.get('app_branding') ?? {}) as Record<string, unknown>;
  const maintenance = (byKey.get('maintenance_mode') ?? {}) as Record<string, unknown>;
  const platformCfg = (byKey.get('platform_config') ?? {}) as Record<string, unknown>;

  let logoUrl: string | null = null;
  if (typeof branding['logoStoragePath'] === 'string' && branding['logoStoragePath']) {
    try {
      logoUrl = await createSignedMediaUrl(branding['logoStoragePath']);
    } catch {
      logoUrl = null;
    }
  }

  return {
    appName: typeof branding['appName'] === 'string' ? branding['appName'] : 'PetOo',
    tagline:
      typeof branding['tagline'] === 'string'
        ? branding['tagline']
        : 'One Platform. Every Pet. Smarter Care.',
    supportEmail:
      typeof branding['supportEmail'] === 'string'
        ? branding['supportEmail']
        : 'support@petoo.app',
    logoUrl,
    maintenanceMode: {
      enabled: Boolean(maintenance['enabled']),
      message:
        typeof maintenance['message'] === 'string'
          ? maintenance['message']
          : 'PetOo is undergoing scheduled maintenance. Please check back shortly.',
    },
    allowPublicRegistration:
      platformCfg['allowPublicRegistration'] !== undefined
        ? Boolean(platformCfg['allowPublicRegistration'])
        : true,
    defaultCurrency:
      typeof platformCfg['defaultCurrency'] === 'string'
        ? platformCfg['defaultCurrency']
        : 'INR',
  };
}

export async function adminGetPlatformSettingsAndHealth() {
  await ensureDefaultPlatformSettings();

  const [rows, dbHealth, storageHealth, activeAdminsCount] = await Promise.all([
    db.select().from(platformSettings),
    verifyDatabaseConnection(),
    checkStorageConnectivity(),
    countActiveAdmins(),
  ]);

  const byKey = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    byKey.set(r.settingKey, r.settingValue);
  }

  const branding = {
    ...(DEFAULT_PLATFORM_SETTINGS[0].settingValue),
    ...(byKey.get('app_branding') ?? {}),
  } as Record<string, unknown>;

  let logoUrl: string | null = null;
  if (typeof branding['logoStoragePath'] === 'string' && branding['logoStoragePath']) {
    try {
      logoUrl = await createSignedMediaUrl(branding['logoStoragePath']);
    } catch {
      logoUrl = null;
    }
  }

  const maintenanceMode = {
    ...(DEFAULT_PLATFORM_SETTINGS[1].settingValue),
    ...(byKey.get('maintenance_mode') ?? {}),
  };

  const notificationConfig = {
    ...(DEFAULT_PLATFORM_SETTINGS[2].settingValue),
    ...(byKey.get('notification_config') ?? {}),
  };

  const platformConfig = {
    ...(DEFAULT_PLATFORM_SETTINGS[3].settingValue),
    ...(byKey.get('platform_config') ?? {}),
  };

  return {
    settings: {
      appBranding: {
        appName: String(branding['appName'] ?? 'PetOo'),
        tagline: String(branding['tagline'] ?? 'One Platform. Every Pet. Smarter Care.'),
        supportEmail: String(branding['supportEmail'] ?? 'support@petoo.app'),
        logoStoragePath:
          typeof branding['logoStoragePath'] === 'string' ? branding['logoStoragePath'] : null,
        logoUrl,
      },
      maintenanceMode: {
        enabled: Boolean((maintenanceMode as Record<string, unknown>)['enabled']),
        message: String(
          (maintenanceMode as Record<string, unknown>)['message'] ??
            'PetOo is undergoing scheduled maintenance.',
        ),
        updatedAt:
          typeof (maintenanceMode as Record<string, unknown>)['updatedAt'] === 'string'
            ? String((maintenanceMode as Record<string, unknown>)['updatedAt'])
            : null,
      },
      notificationConfig,
      platformConfig,
    },
    systemHealth: {
      environment: process.env['NODE_ENV'] || 'development',
      database: {
        mode: dbHealth.mode,
        configured: dbHealth.configured,
        connected: dbHealth.connected,
        sslEnabled: dbHealth.sslEnabled,
      },
      storage: {
        mode: storageHealth.mode,
        configured: storageHealth.configured,
        connected: storageHealth.connected,
        bucket: storageHealth.bucket,
        privateBucket: storageHealth.privateBucket ?? null,
      },
      integrations: {
        firebaseAuthConfigured: true,
        geminiApiConfigured: Boolean(process.env['GEMINI_API_KEY']?.trim()),
        mediaSigningConfigured:
          Boolean(process.env['MEDIA_SIGNING_SECRET']?.trim()) &&
          (process.env['MEDIA_SIGNING_SECRET']?.trim().length ?? 0) >= 32,
        adminBootstrapConfigured: getConfiguredAdminEmails().length > 0,
      },
      activeAdminsCount,
      checkedAt: new Date().toISOString(),
    },
  };
}

export async function adminUpdatePlatformSettingKey(
  actor: { userId: string; firebaseUid: string; role: string; requestId?: string | null },
  settingKey: 'app_branding' | 'maintenance_mode' | 'notification_config' | 'platform_config',
  settingValue: Record<string, unknown>,
) {
  await ensureDefaultPlatformSettings();
  const existingRows = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.settingKey, settingKey))
    .limit(1);

  const mergedValue: Record<string, unknown> = {
    ...(existingRows[0]?.settingValue ?? {}),
    ...settingValue,
    ...(settingKey === 'maintenance_mode' ? { updatedAt: new Date().toISOString() } : {}),
  };

  await db
    .insert(platformSettings)
    .values({
      settingKey,
      settingValue: mergedValue,
      updatedByUserId: actor.userId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.settingKey,
      set: {
        settingValue: mergedValue,
        updatedByUserId: actor.userId,
        updatedAt: new Date(),
      },
    });

  if (settingKey === 'maintenance_mode') {
    invalidateMaintenanceModeCache();
  }

  await recordPlatformAuditLog({
    actorUserId: actor.userId,
    actorFirebaseUid: actor.firebaseUid,
    actorRole: actor.role,
    action:
      settingKey === 'maintenance_mode'
        ? Boolean(mergedValue['enabled'])
          ? 'maintenance_mode_enabled'
          : 'maintenance_mode_disabled'
        : 'platform_setting_updated',
    affectedEntity: 'platform_setting',
    entityId: settingKey,
    summary:
      settingKey === 'maintenance_mode'
        ? `Maintenance mode ${Boolean(mergedValue['enabled']) ? 'enabled' : 'disabled'}.`
        : `Updated platform setting "${settingKey}".`,
    requestId: actor.requestId,
    metadata: mergedValue,
  });

  return adminGetPlatformSettingsAndHealth();
}
