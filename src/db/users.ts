import { and, desc, eq, or, sql } from 'drizzle-orm';
import {
  DatabaseConfigurationError,
  DatabaseConnectionError,
  db,
} from './index.ts';
import {
  businesses,
  businessStaff,
  clinics,
  contactInquiries,
  notifications,
  pets,
  platformAuditLogs,
  roleChangeRequests,
  species,
  userAccountHistory,
  users,
  veterinarianProfiles,
  veterinarians,
  type UserRecord,
  type UserRole,
} from './schema.ts';
import { ensureDefaultSpecies } from './seed.ts';

export class AdminGuardError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 409) {
    super(message);
    this.name = 'AdminGuardError';
    this.statusCode = statusCode;
  }
}

export class RoleSelectionRequiredError extends Error {
  readonly statusCode = 400;
  readonly code = 'ROLE_SELECTION_REQUIRED';
  constructor(
    message = 'Please select your account role (Pet Owner, Veterinarian, or Pet Business) to complete registration.',
  ) {
    super(message);
    this.name = 'RoleSelectionRequiredError';
  }
}

export class ExistingAccountRoleConflictError extends Error {
  readonly statusCode = 409;
  readonly code = 'ROLE_CONFLICT_EXISTING_ACCOUNT';
  readonly existingRole: UserRole;
  readonly requestedRole: PublicRegistrableRole;
  constructor(existingRole: UserRole, requestedRole: PublicRegistrableRole) {
    const roleLabelMap: Record<UserRole, string> = {
      pet_owner: 'Pet Owner',
      veterinarian: 'Veterinarian',
      business_owner: 'Pet Business',
      admin: 'Administrator',
    };
    super(
      `An account with this email already exists as a ${roleLabelMap[existingRole]}. Sign in to keep your existing account intact${
        existingRole === 'pet_owner' && requestedRole === 'veterinarian'
          ? ', or submit a Veterinarian Onboarding Request from Account Settings.'
          : '.'
      }`,
    );
    this.name = 'ExistingAccountRoleConflictError';
    this.existingRole = existingRole;
    this.requestedRole = requestedRole;
  }
}

export class RoleChangeRequestError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'RoleChangeRequestError';
    this.statusCode = statusCode;
  }
}

export function getConfiguredAdminEmails(): string[] {
  const raw = process.env['ADMIN_EMAIL']?.trim() ?? '';
  if (!raw) return [];
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isConfiguredAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return getConfiguredAdminEmails().includes(normalized);
}

export type PublicRegistrableRole = 'pet_owner' | 'veterinarian' | 'business_owner';

const ROLE_ORDER: UserRole[] = ['pet_owner', 'veterinarian', 'business_owner', 'admin'];
const VALID_ROLES = new Set<UserRole>(ROLE_ORDER);

export function mergeApprovedRoles(
  rawExisting: unknown,
  currentRole: UserRole,
  extraRoles: UserRole[] = [],
  allowAdminGrant = false,
): UserRole[] {
  const existingArr = Array.isArray(rawExisting) ? rawExisting : [];
  const hasAdminAlready =
    currentRole === 'admin' || existingArr.includes('admin') || allowAdminGrant;
  const collected = new Set<UserRole>();

  for (const r of [...existingArr, currentRole, ...extraRoles]) {
    if (typeof r === 'string' && VALID_ROLES.has(r as UserRole)) {
      const roleVal = r as UserRole;
      if (roleVal === 'admin' && !hasAdminAlready) continue;
      collected.add(roleVal);
    }
  }

  return ROLE_ORDER.filter((r) => collected.has(r));
}

export async function getEffectiveApprovedRolesForUser(
  user: UserRecord,
): Promise<UserRole[]> {
  let approvedRequestRoles: UserRole[] = [];
  try {
    const approvedRequests = await db
      .select({
        currentRole: roleChangeRequests.currentRole,
        requestedRole: roleChangeRequests.requestedRole,
      })
      .from(roleChangeRequests)
      .where(
        and(
          eq(roleChangeRequests.userId, user.id),
          eq(roleChangeRequests.status, 'approved'),
        ),
      );
    for (const r of approvedRequests) {
      if (r.currentRole && r.currentRole !== 'admin') {
        approvedRequestRoles.push(r.currentRole);
      }
      if (r.requestedRole && r.requestedRole !== 'admin') {
        approvedRequestRoles.push(r.requestedRole);
      }
    }
  } catch {
    approvedRequestRoles = [];
  }

  return mergeApprovedRoles(user.approvedRoles, user.role, approvedRequestRoles);
}

export function normalizePublicRegistrableRole(
  rawRole: string | undefined | null,
): PublicRegistrableRole | 'admin' | 'invalid' | undefined {
  if (rawRole === undefined || rawRole === null) return undefined;
  const normalized = rawRole.trim().toLowerCase();
  if (!normalized) return undefined;
  if (normalized === 'admin' || normalized === 'administrator') return 'admin';
  if (normalized === 'owner' || normalized === 'pet_owner') return 'pet_owner';
  if (normalized === 'veterinarian' || normalized === 'vet') return 'veterinarian';
  if (normalized === 'business' || normalized === 'business_owner') return 'business_owner';
  return 'invalid';
}

export interface SyncUserInput {
  firebaseUid: string;
  email: string;
  emailVerified: boolean;
  fullName?: string;
  avatarUrl?: string;
  requestedRole?: PublicRegistrableRole;
  mode?: 'register' | 'login';
  requireExplicitRole?: boolean;
  phone?: string;
  clinicName?: string;
  clinicAddress?: string;
  licenseNumber?: string;
  qualification?: string;
  yearsExperience?: number;
  specialization?: string;
  businessName?: string;
  businessType?: string;
  city?: string;
}

export async function getUserByFirebaseUid(firebaseUid: string): Promise<UserRecord | null> {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.firebaseUid, firebaseUid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
      throw error;
    }
    console.error('Database query failed in getUserByFirebaseUid:', error);
    throw new Error('Unable to retrieve user profile.', { cause: error });
  }
}

async function notifyActiveAdmins(params: {
  title: string;
  message: string;
  category: string;
  actionUrl: string;
}) {
  try {
    const adminRows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'admin'), eq(users.accountStatus, 'active')));
    for (const admin of adminRows) {
      await db.insert(notifications).values({
        userId: admin.id,
        title: params.title.slice(0, 140),
        message: params.message.slice(0, 500),
        category: params.category.slice(0, 60),
        isRead: false,
        actionUrl: params.actionUrl,
      });
    }
  } catch (err) {
    console.error('Non-fatal admin notification failure:', err);
  }
}

export async function syncAuthenticatedUser(input: SyncUserInput) {
  try {
    const normalizedEmail = input.email.trim().toLowerCase();
    const isConfiguredAdmin =
      input.emailVerified && isConfiguredAdminEmail(normalizedEmail);

    const existing = await getUserByFirebaseUid(input.firebaseUid);

    if (!existing) {
      if (!isConfiguredAdmin && !input.requestedRole && input.requireExplicitRole) {
        throw new RoleSelectionRequiredError();
      }

      const assignedRole: UserRole = isConfiguredAdmin
        ? 'admin'
        : input.requestedRole ?? 'pet_owner';

      const inserted = await db
        .insert(users)
        .values({
          firebaseUid: input.firebaseUid,
          email: input.email,
          fullName: input.fullName?.trim() || input.email.split('@')[0] || 'PetOo Member',
          phone: input.phone?.trim() || null,
          avatarUrl: input.avatarUrl || null,
          role: assignedRole,
          approvedRoles: [assignedRole],
          emailVerified: input.emailVerified,
          accountStatus: 'active',
        })
        .onConflictDoUpdate({
          target: users.firebaseUid,
          set: {
            email: input.email,
            emailVerified: input.emailVerified,
            updatedAt: new Date(),
          },
        })
        .returning();

      const user = inserted[0];

      if (assignedRole === 'veterinarian') {
        let clinicId: string | null = null;
        if (input.clinicName?.trim()) {
          const clinicRows = await db
            .insert(clinics)
            .values({
              name: input.clinicName.trim(),
              address: input.clinicAddress?.trim() || null,
              city: input.city?.trim() || null,
              email: input.email,
              licenseNumber: input.licenseNumber?.trim() || null,
              verificationStatus: 'pending',
            })
            .returning();
          clinicId = clinicRows[0]?.id ?? null;
        }

        const safeYears =
          typeof input.yearsExperience === 'number' && Number.isFinite(input.yearsExperience)
            ? Math.max(0, Math.min(80, Math.floor(input.yearsExperience)))
            : 0;

        const vetInserted = await db
          .insert(veterinarians)
          .values({
            userId: user.id,
            clinicId,
            licenseNumber: input.licenseNumber?.trim() || null,
            specialization: input.specialization?.trim() || 'General Companion Medicine',
            yearsExperience: safeYears,
            verificationStatus: 'pending',
          })
          .onConflictDoNothing({ target: veterinarians.userId })
          .returning();

        await db
          .insert(veterinarianProfiles)
          .values({
            userId: user.id,
            veterinarianId: vetInserted[0]?.id ?? null,
            firebaseUid: user.firebaseUid,
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            qualification: input.qualification?.trim() || null,
            specialization: input.specialization?.trim() || 'General Companion Medicine',
            yearsExperience: safeYears,
            licenseNumber: input.licenseNumber?.trim() || null,
            clinicName: input.clinicName?.trim() || null,
            clinicAddress: input.clinicAddress?.trim() || null,
            city: input.city?.trim() || null,
            verificationStatus: 'pending',
          })
          .onConflictDoNothing({ target: veterinarianProfiles.firebaseUid });
      } else if (assignedRole === 'business_owner') {
        await db.insert(businesses).values({
          ownerId: user.id,
          firebaseUid: user.firebaseUid,
          name: input.businessName?.trim() || `${user.fullName}'s Pet Care`,
          businessType: input.businessType?.trim() || 'Pet grooming',
          city: input.city?.trim() || null,
          email: input.email,
          verificationStatus: 'pending',
        });
      }

      await db.insert(notifications).values({
        userId: user.id,
        title: 'Welcome to PetOo',
        message:
          assignedRole === 'pet_owner'
            ? 'Your PetOo account is ready. Add your companion profiles and build Smart Care routines.'
            : assignedRole === 'admin'
              ? 'Administrator console access is active.'
              : assignedRole === 'veterinarian'
                ? 'Your Veterinarian Portal profile is saved with pending verification. Upload your license and clinic documents inside My Profile.'
                : 'Your partner profile is saved and queued for administrator verification.',
        category: 'onboarding',
        actionUrl:
          assignedRole === 'veterinarian'
            ? '/dashboard/vet'
            : assignedRole === 'business_owner'
              ? '/dashboard/business'
              : assignedRole === 'admin'
                ? '/dashboard/admin'
                : '/dashboard/owner',
      });

      if (assignedRole === 'veterinarian') {
        await notifyActiveAdmins({
          title: 'New Veterinarian Verification Pending',
          message: `${user.fullName} (${user.email}) registered as a Veterinarian and is awaiting credential verification.`,
          category: 'vet_verification',
          actionUrl: '/dashboard/admin',
        });
      } else if (assignedRole === 'business_owner') {
        await notifyActiveAdmins({
          title: 'New Pet Business Verification Pending',
          message: `${user.fullName} (${user.email}) registered a Pet Business and is awaiting verification.`,
          category: 'business_verification',
          actionUrl: '/dashboard/admin',
        });
      }

      const emailMatches = await db
        .select()
        .from(businessStaff)
        .where(eq(businessStaff.email, input.email.trim().toLowerCase()));
      for (const row of emailMatches) {
        if (!row.staffFirebaseUid && row.isActive) {
          await db
            .update(businessStaff)
            .set({ staffFirebaseUid: user.firebaseUid, updatedAt: new Date() })
            .where(eq(businessStaff.id, row.id));
        }
      }

      return await getUserWithRoleDetails(user.firebaseUid);
    }

    // Existing account protection: NEVER silently switch an existing account's role on public registration
    if (
      input.mode === 'register' &&
      input.requestedRole &&
      input.requestedRole !== existing.role &&
      !isConfiguredAdmin
    ) {
      throw new ExistingAccountRoleConflictError(existing.role, input.requestedRole);
    }

    const emailMatches = await db
      .select()
      .from(businessStaff)
      .where(eq(businessStaff.email, input.email.trim().toLowerCase()));
    for (const row of emailMatches) {
      if (!row.staffFirebaseUid && row.isActive) {
        await db
          .update(businessStaff)
          .set({ staffFirebaseUid: input.firebaseUid, updatedAt: new Date() })
          .where(eq(businessStaff.id, row.id));
      }
    }

    const existingApprovedRoles = await getEffectiveApprovedRolesForUser(existing);
    const shouldGrantEnvAdmin = isConfiguredAdmin && !existingApprovedRoles.includes('admin');
    const nextApprovedRoles = shouldGrantEnvAdmin
      ? mergeApprovedRoles(existingApprovedRoles, 'admin', [], true)
      : existingApprovedRoles;

    const updated = await db
      .update(users)
      .set({
        email: input.email,
        emailVerified: input.emailVerified,
        ...(shouldGrantEnvAdmin ? { role: 'admin' as UserRole, approvedRoles: nextApprovedRoles } : {}),
        ...(input.avatarUrl && !existing.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.firebaseUid, input.firebaseUid))
      .returning();

    return await getUserWithRoleDetails(updated[0].firebaseUid);
  } catch (error) {
    if (
      error instanceof DatabaseConfigurationError ||
      error instanceof DatabaseConnectionError ||
      error instanceof RoleSelectionRequiredError ||
      error instanceof ExistingAccountRoleConflictError
    ) {
      throw error;
    }
    console.error('Database user sync failed:', error);
    throw new Error('Unable to sync user account with the main database.', { cause: error });
  }
}

export async function getUserWithRoleDetails(firebaseUid: string) {
  try {
    const user = await getUserByFirebaseUid(firebaseUid);
    if (!user) return null;

    const effectiveApprovedRoles = await getEffectiveApprovedRolesForUser(user);
    const userWithApprovedRoles: UserRecord = {
      ...user,
      approvedRoles: effectiveApprovedRoles,
    };

    let veterinarianProfile = null;
    let businessProfile = null;

    if (user.role === 'veterinarian' || effectiveApprovedRoles.includes('veterinarian')) {
      const vpRows = await db
        .select({
          id: veterinarianProfiles.id,
          licenseNumber: veterinarianProfiles.licenseNumber,
          specialization: veterinarianProfiles.specialization,
          yearsExperience: veterinarianProfiles.yearsExperience,
          bio: veterinarianProfiles.bio,
          verificationStatus: veterinarianProfiles.verificationStatus,
          clinicName: veterinarianProfiles.clinicName,
          clinicCity: veterinarianProfiles.city,
        })
        .from(veterinarianProfiles)
        .where(eq(veterinarianProfiles.firebaseUid, user.firebaseUid))
        .limit(1);

      if (vpRows[0]) {
        veterinarianProfile = vpRows[0];
      } else {
        const vetRows = await db
          .select({
            id: veterinarians.id,
            licenseNumber: veterinarians.licenseNumber,
            specialization: veterinarians.specialization,
            yearsExperience: veterinarians.yearsExperience,
            bio: veterinarians.bio,
            verificationStatus: veterinarians.verificationStatus,
            clinicName: clinics.name,
            clinicCity: clinics.city,
          })
          .from(veterinarians)
          .leftJoin(clinics, eq(veterinarians.clinicId, clinics.id))
          .where(eq(veterinarians.userId, user.id))
          .limit(1);
        veterinarianProfile = vetRows[0] ?? null;
      }
    }

    if (user.role === 'business_owner' || effectiveApprovedRoles.includes('business_owner')) {
      const bizRows = await db
        .select()
        .from(businesses)
        .where(eq(businesses.ownerId, user.id))
        .limit(1);
      businessProfile = bizRows[0] ?? null;
    }

    let businessStaffMembership: {
      businessId: string;
      businessName: string;
      role: 'business_owner' | 'business_manager' | 'service_staff';
    } | null = null;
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
      const staffBizRows = await db
        .select()
        .from(businesses)
        .where(eq(businesses.id, staffRows[0].businessId))
        .limit(1);
      if (staffBizRows[0]) {
        businessStaffMembership = {
          businessId: staffBizRows[0].id,
          businessName: staffBizRows[0].name,
          role:
            (staffRows[0].role as 'business_owner' | 'business_manager' | 'service_staff') ||
            'service_staff',
        };
      }
    }

    const [roleRequestRows, userNotifications] = await Promise.all([
      db
        .select()
        .from(roleChangeRequests)
        .where(eq(roleChangeRequests.userId, user.id))
        .orderBy(desc(roleChangeRequests.createdAt))
        .limit(1),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(10),
    ]);

    return {
      user: userWithApprovedRoles,
      veterinarianProfile,
      businessProfile,
      businessStaffMembership,
      pendingVetRoleRequest: roleRequestRows[0] ?? null,
      notifications: userNotifications,
    };
  } catch (error) {
    if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
      throw error;
    }
    console.error('Database query failed in getUserWithRoleDetails:', error);
    throw new Error('Unable to load user profile details.', { cause: error });
  }
}

export async function updateOwnProfile(
  firebaseUid: string,
  updates: { fullName?: string; phone?: string; preferredLocale?: string },
) {
  try {
    const existing = await getUserByFirebaseUid(firebaseUid);
    if (!existing) {
      return null;
    }

    const rows = await db
      .update(users)
      .set({
        ...(updates.fullName !== undefined ? { fullName: updates.fullName.trim() } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone.trim() || null } : {}),
        ...(updates.preferredLocale !== undefined
          ? { preferredLocale: updates.preferredLocale.trim() }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.firebaseUid, firebaseUid))
      .returning();

    return rows[0] ?? null;
  } catch (error) {
    console.error('Database update failed in updateOwnProfile:', error);
    throw new Error('Unable to update profile settings.', { cause: error });
  }
}

export async function updatePartnerDetails(
  user: UserRecord,
  updates: {
    clinicName?: string;
    licenseNumber?: string;
    specialization?: string;
    bio?: string;
    businessName?: string;
    businessType?: string;
    city?: string;
    description?: string;
  },
) {
  try {
    if (user.role === 'veterinarian') {
      const existingVet = await db
        .select()
        .from(veterinarians)
        .where(eq(veterinarians.userId, user.id))
        .limit(1);

      if (existingVet[0]) {
        await db
          .update(veterinarians)
          .set({
            ...(updates.licenseNumber !== undefined ? { licenseNumber: updates.licenseNumber.trim() || null } : {}),
            ...(updates.specialization !== undefined ? { specialization: updates.specialization.trim() } : {}),
            ...(updates.bio !== undefined ? { bio: updates.bio.trim() || null } : {}),
            updatedAt: new Date(),
          })
          .where(eq(veterinarians.id, existingVet[0].id));

        if (updates.clinicName !== undefined && existingVet[0].clinicId) {
          await db
            .update(clinics)
            .set({
              name: updates.clinicName.trim(),
              ...(updates.city !== undefined ? { city: updates.city.trim() || null } : {}),
              updatedAt: new Date(),
            })
            .where(eq(clinics.id, existingVet[0].clinicId));
        } else if (updates.clinicName?.trim() && !existingVet[0].clinicId) {
          const createdClinic = await db
            .insert(clinics)
            .values({
              name: updates.clinicName.trim(),
              city: updates.city?.trim() || null,
              email: user.email,
              verificationStatus: 'pending',
            })
            .returning();
          if (createdClinic[0]) {
            await db
              .update(veterinarians)
              .set({ clinicId: createdClinic[0].id, updatedAt: new Date() })
              .where(eq(veterinarians.id, existingVet[0].id));
          }
        }
      }
    } else if (user.role === 'business_owner') {
      const existingBiz = await db
        .select()
        .from(businesses)
        .where(eq(businesses.ownerId, user.id))
        .limit(1);

      if (existingBiz[0]) {
        await db
          .update(businesses)
          .set({
            ...(updates.businessName !== undefined ? { name: updates.businessName.trim() } : {}),
            ...(updates.businessType !== undefined ? { businessType: updates.businessType.trim() } : {}),
            ...(updates.city !== undefined ? { city: updates.city.trim() || null } : {}),
            ...(updates.description !== undefined ? { description: updates.description.trim() || null } : {}),
            updatedAt: new Date(),
          })
          .where(eq(businesses.id, existingBiz[0].id));
      }
    }

    return await getUserWithRoleDetails(user.firebaseUid);
  } catch (error) {
    console.error('Database update failed in updatePartnerDetails:', error);
    throw new Error('Unable to update partner profile.', { cause: error });
  }
}

export async function getActiveSpeciesList() {
  try {
    await ensureDefaultSpecies();
    return await db.select().from(species).orderBy(species.id);
  } catch (error) {
    console.error('Database query failed in getActiveSpeciesList:', error);
    throw new Error('Unable to load supported species directory.', { cause: error });
  }
}

export async function createContactInquiry(input: {
  fullName: string;
  email: string;
  roleInterest: string;
  message: string;
}) {
  try {
    const rows = await db
      .insert(contactInquiries)
      .values({
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        roleInterest: input.roleInterest,
        message: input.message.trim(),
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database insert failed in createContactInquiry:', error);
    throw new Error('Unable to submit your inquiry right now.', { cause: error });
  }
}

export async function getDashboardOverview(user: UserRecord) {
  try {
    await ensureDefaultSpecies();
    const speciesCountRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(species)
      .where(eq(species.isActive, true));
    const speciesCount = speciesCountRows[0]?.count ?? 0;

    if (user.role === 'admin') {
      const [userCountRow, vetProfilesRows, bizRows, inquiryCountRow] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(users),
        db.select().from(veterinarianProfiles),
        db.select().from(businesses),
        db.select({ count: sql<number>`count(*)::int` }).from(contactInquiries),
      ]);

      const pendingVetVerifications = vetProfilesRows.filter(
        (v) => v.verificationStatus === 'pending' || v.verificationStatus === 'requires_info',
      ).length;
      const pendingBusinessVerifications = bizRows.filter(
        (b) => b.verificationStatus === 'pending' || b.verificationStatus === 'requires_info',
      ).length;

      return {
        speciesCount,
        totalUsers: userCountRow[0]?.count ?? 0,
        pendingVetVerifications,
        pendingBusinessVerifications,
        totalInquiries: inquiryCountRow[0]?.count ?? 0,
      };
    }

    const petCountRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(pets)
      .where(eq(pets.ownerId, user.id));

    return {
      speciesCount,
      petCount: petCountRows[0]?.count ?? 0,
    };
  } catch (error) {
    console.error('Database query failed in getDashboardOverview:', error);
    throw new Error('Unable to load dashboard summary.', { cause: error });
  }
}

export async function listAllUsersForAdmin() {
  try {
    return await db.select().from(users).orderBy(desc(users.createdAt)).limit(100);
  } catch (error) {
    console.error('Database query failed in listAllUsersForAdmin:', error);
    throw new Error('Unable to list platform users.', { cause: error });
  }
}

export async function countActiveAdmins(): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.role, 'admin'), eq(users.accountStatus, 'active')));
  return rows[0]?.count ?? 0;
}

export async function adminUpdateUserRoleAndStatus(
  targetUserId: string,
  updates: {
    role?: UserRole;
    accountStatus?: 'active' | 'pending_verification' | 'suspended';
    reason?: string | null;
  },
  actor?: {
    id: string;
    firebaseUid: string;
    role: string;
    requestId?: string | null;
  },
) {
  try {
    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);
    const current = existingRows[0];
    if (!current) return null;

    const nextRole = updates.role ?? current.role;
    const nextStatus = updates.accountStatus ?? current.accountStatus;

    const wasActiveAdmin =
      current.role === 'admin' && current.accountStatus === 'active';
    const remainsActiveAdmin =
      nextRole === 'admin' && nextStatus === 'active';

    if (wasActiveAdmin && !remainsActiveAdmin) {
      const activeAdmins = await countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new AdminGuardError(
          'Cannot demote or suspend the last active platform administrator.',
          409,
        );
      }
    }

    const currentApproved = await getEffectiveApprovedRolesForUser(current);
    let nextApprovedRoles = currentApproved;
    if (updates.role) {
      if (current.role === 'admin' && updates.role !== 'admin') {
        nextApprovedRoles = currentApproved.filter((r) => r !== 'admin');
        if (!nextApprovedRoles.includes(updates.role)) {
          nextApprovedRoles = mergeApprovedRoles(nextApprovedRoles, updates.role);
        }
      } else {
        nextApprovedRoles = mergeApprovedRoles(
          currentApproved,
          updates.role,
          [],
          updates.role === 'admin',
        );
      }
    }

    const rows = await db
      .update(users)
      .set({
        ...(updates.role
          ? { role: updates.role, approvedRoles: nextApprovedRoles }
          : {}),
        ...(updates.accountStatus ? { accountStatus: updates.accountStatus } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetUserId))
      .returning();

    const updated = rows[0] ?? null;
    if (updated && (nextRole !== current.role || nextStatus !== current.accountStatus)) {
      const reasonText = updates.reason?.trim() || null;
      await db.insert(userAccountHistory).values({
        targetUserId: updated.id,
        actorUserId: actor?.id ?? null,
        actorFirebaseUid: actor?.firebaseUid ?? 'system',
        actorRole: actor?.role ?? 'admin',
        previousRole: current.role,
        newRole: updated.role,
        previousStatus: current.accountStatus,
        newStatus: updated.accountStatus,
        reason: reasonText,
        requestId: actor?.requestId ?? null,
      });

      const actions: string[] = [];
      if (nextRole !== current.role) {
        actions.push(`role ${current.role} -> ${updated.role}`);
      }
      if (nextStatus !== current.accountStatus) {
        actions.push(`status ${current.accountStatus} -> ${updated.accountStatus}`);
      }

      await db.insert(platformAuditLogs).values({
        actorUserId: actor?.id ?? null,
        actorFirebaseUid: actor?.firebaseUid ?? 'system',
        actorRole: actor?.role ?? 'admin',
        action:
          nextStatus === 'suspended' && current.accountStatus !== 'suspended'
            ? 'user_suspended'
            : nextStatus === 'active' && current.accountStatus === 'suspended'
              ? 'user_reactivated'
              : nextRole !== current.role
                ? 'user_role_updated'
                : 'user_status_updated',
        affectedEntity: 'user',
        entityId: updated.id,
        summary: `Updated user ${updated.fullName} (${updated.email}): ${actions.join(', ')}${
          reasonText ? ` — ${reasonText}` : ''
        }`,
        requestId: actor?.requestId ?? null,
        metadata: {
          previousRole: current.role,
          newRole: updated.role,
          previousStatus: current.accountStatus,
          newStatus: updated.accountStatus,
        },
      });
    }

    return updated;
  } catch (error) {
    if (error instanceof AdminGuardError) {
      throw error;
    }
    console.error('Database update failed in adminUpdateUserRoleAndStatus:', error);
    throw new Error('Unable to update user permissions.', { cause: error });
  }
}

export async function listVerificationQueuesForAdmin() {
  try {
    const [vetRows, bizRows, inquiryRows] = await Promise.all([
      db
        .select({
          id: veterinarians.id,
          userId: veterinarians.userId,
          fullName: users.fullName,
          email: users.email,
          licenseNumber: veterinarians.licenseNumber,
          specialization: veterinarians.specialization,
          verificationStatus: veterinarians.verificationStatus,
          clinicName: clinics.name,
          createdAt: veterinarians.createdAt,
        })
        .from(veterinarians)
        .innerJoin(users, eq(veterinarians.userId, users.id))
        .leftJoin(clinics, eq(veterinarians.clinicId, clinics.id))
        .orderBy(desc(veterinarians.createdAt)),
      db
        .select({
          id: businesses.id,
          ownerId: businesses.ownerId,
          ownerName: users.fullName,
          ownerEmail: users.email,
          name: businesses.name,
          businessType: businesses.businessType,
          city: businesses.city,
          verificationStatus: businesses.verificationStatus,
          createdAt: businesses.createdAt,
        })
        .from(businesses)
        .innerJoin(users, eq(businesses.ownerId, users.id))
        .orderBy(desc(businesses.createdAt)),
      db.select().from(contactInquiries).orderBy(desc(contactInquiries.createdAt)).limit(50),
    ]);

    return {
      veterinarians: vetRows,
      businesses: bizRows,
      inquiries: inquiryRows,
    };
  } catch (error) {
    console.error('Database query failed in listVerificationQueuesForAdmin:', error);
    throw new Error('Unable to load verification queues.', { cause: error });
  }
}

export async function adminVerifyVeterinarian(
  vetId: string,
  status: 'verified' | 'rejected' | 'pending',
) {
  try {
    const rows = await db
      .update(veterinarians)
      .set({
        verificationStatus: status,
        verifiedAt: status === 'verified' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(veterinarians.id, vetId))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database update failed in adminVerifyVeterinarian:', error);
    throw new Error('Unable to update veterinarian verification status.', { cause: error });
  }
}

export async function adminVerifyBusiness(
  businessId: string,
  status: 'verified' | 'rejected' | 'pending',
) {
  try {
    const rows = await db
      .update(businesses)
      .set({
        verificationStatus: status,
        verifiedAt: status === 'verified' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, businessId))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database update failed in adminVerifyBusiness:', error);
    throw new Error('Unable to update business verification status.', { cause: error });
  }
}

export async function adminCreateSpecies(input: {
  slug: string;
  name: string;
  category: string;
  careDomain: string;
  description: string;
}) {
  try {
    const rows = await db
      .insert(species)
      .values({
        slug: input.slug.trim().toLowerCase(),
        name: input.name.trim(),
        category: input.category.trim(),
        careDomain: input.careDomain.trim(),
        description: input.description.trim(),
        isActive: true,
        metadataSchema: { customSpecies: true },
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database insert failed in adminCreateSpecies:', error);
    throw new Error('Unable to create new species entry. Ensure the slug is unique.', {
      cause: error,
    });
  }
}

export async function submitVeterinarianRoleRequest(
  user: UserRecord,
  input: {
    fullName: string;
    phone?: string | null;
    qualification?: string | null;
    specialization: string;
    yearsExperience: number;
    licenseNumber: string;
    clinicName: string;
    clinicAddress?: string | null;
    city?: string | null;
    bio?: string | null;
  },
) {
  if (user.accountStatus === 'suspended') {
    throw new RoleChangeRequestError('Your account is suspended and cannot request role changes.', 403);
  }
  const effectiveApproved = await getEffectiveApprovedRolesForUser(user);
  if (user.role === 'veterinarian' || effectiveApproved.includes('veterinarian')) {
    throw new RoleChangeRequestError('Your account already has approved Veterinarian Portal access.', 409);
  }
  if (user.role === 'admin') {
    throw new RoleChangeRequestError('Administrator accounts cannot request a role downgrade here.', 403);
  }

  const existingPending = await db
    .select()
    .from(roleChangeRequests)
    .where(and(eq(roleChangeRequests.userId, user.id), eq(roleChangeRequests.status, 'pending')))
    .limit(1);

  const safeYears = Math.max(0, Math.min(80, Math.floor(input.yearsExperience)));
  let savedRequest;

  if (existingPending[0]) {
    const updated = await db
      .update(roleChangeRequests)
      .set({
        fullName: input.fullName.trim(),
        phone: input.phone?.trim() || null,
        qualification: input.qualification?.trim() || null,
        specialization: input.specialization.trim(),
        yearsExperience: safeYears,
        licenseNumber: input.licenseNumber.trim(),
        clinicName: input.clinicName.trim(),
        clinicAddress: input.clinicAddress?.trim() || null,
        city: input.city?.trim() || null,
        bio: input.bio?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(roleChangeRequests.id, existingPending[0].id))
      .returning();
    savedRequest = updated[0];
  } else {
    const inserted = await db
      .insert(roleChangeRequests)
      .values({
        userId: user.id,
        firebaseUid: user.firebaseUid,
        currentRole: user.role,
        requestedRole: 'veterinarian',
        fullName: input.fullName.trim(),
        email: user.email,
        phone: input.phone?.trim() || user.phone || null,
        qualification: input.qualification?.trim() || null,
        specialization: input.specialization.trim(),
        yearsExperience: safeYears,
        licenseNumber: input.licenseNumber.trim(),
        clinicName: input.clinicName.trim(),
        clinicAddress: input.clinicAddress?.trim() || null,
        city: input.city?.trim() || null,
        bio: input.bio?.trim() || null,
        status: 'pending',
      })
      .returning();
    savedRequest = inserted[0];
  }

  await db.insert(platformAuditLogs).values({
    actorUserId: user.id,
    actorFirebaseUid: user.firebaseUid,
    actorRole: user.role,
    action: 'vet_role_change_requested',
    affectedEntity: 'role_change_request',
    entityId: savedRequest.id,
    summary: `${user.fullName} (${user.email}) submitted a Veterinarian onboarding & role-change request (License: ${input.licenseNumber.trim()}).`,
    metadata: {
      currentRole: user.role,
      requestedRole: 'veterinarian',
      clinicName: input.clinicName.trim(),
    },
  });

  await notifyActiveAdmins({
    title: 'Veterinarian Role-Change Request Submitted',
    message: `${user.fullName} (${user.email}) applied to transition from ${user.role} to Veterinarian.`,
    category: 'vet_verification',
    actionUrl: '/dashboard/admin',
  });

  return savedRequest;
}

export async function listVeterinarianRoleRequestsForAdmin() {
  return db
    .select()
    .from(roleChangeRequests)
    .orderBy(desc(roleChangeRequests.createdAt));
}

export async function reviewVeterinarianRoleRequest(params: {
  requestId: string;
  adminUser: UserRecord;
  decision: 'approve_pending_docs' | 'approve_verified' | 'reject';
  reviewNotes?: string | null;
  traceRequestId?: string | null;
}) {
  const existingRows = await db
    .select()
    .from(roleChangeRequests)
    .where(eq(roleChangeRequests.id, params.requestId))
    .limit(1);

  const reqRecord = existingRows[0];
  if (!reqRecord) {
    return null;
  }

  if (reqRecord.status !== 'pending') {
    throw new RoleChangeRequestError('This role-change request has already been reviewed.', 409);
  }

  const targetUserRows = await db
    .select()
    .from(users)
    .where(eq(users.id, reqRecord.userId))
    .limit(1);
  const targetUser = targetUserRows[0];
  if (!targetUser) {
    throw new RoleChangeRequestError('Target user account no longer exists.', 404);
  }

  const trimmedNotes = params.reviewNotes?.trim() || null;

  if (params.decision === 'reject') {
    const rejectedRows = await db
      .update(roleChangeRequests)
      .set({
        status: 'rejected',
        reviewNotes: trimmedNotes || 'Veterinary credentials did not meet approval requirements.',
        reviewedByAdminUid: params.adminUser.firebaseUid,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(roleChangeRequests.id, reqRecord.id))
      .returning();

    await db.insert(notifications).values({
      userId: targetUser.id,
      title: 'Veterinarian Role Request Declined',
      message:
        trimmedNotes ||
        'Your request to transition to a Veterinarian account was declined. Your existing Pet Owner account remains active.',
      category: 'verification',
      actionUrl: '/dashboard/owner/settings',
    });

    await db.insert(platformAuditLogs).values({
      actorUserId: params.adminUser.id,
      actorFirebaseUid: params.adminUser.firebaseUid,
      actorRole: 'admin',
      action: 'vet_role_change_rejected',
      affectedEntity: 'role_change_request',
      entityId: reqRecord.id,
      summary: `Rejected Veterinarian role-change request for ${targetUser.email}.`,
      requestId: params.traceRequestId ?? null,
    });

    return { request: rejectedRows[0], user: targetUser, vetProfile: null };
  }

  if (targetUser.role === 'admin') {
    throw new RoleChangeRequestError('Cannot overwrite an active administrator role.', 409);
  }

  const nextVerificationStatus =
    params.decision === 'approve_verified' ? 'verified' : 'pending';

  const existingApprovedRoles = await getEffectiveApprovedRolesForUser(targetUser);
  const nextApprovedRoles = mergeApprovedRoles(
    existingApprovedRoles,
    'veterinarian',
    [targetUser.role, reqRecord.currentRole],
  );

  const updatedUsers = await db
    .update(users)
    .set({
      role: 'veterinarian',
      approvedRoles: nextApprovedRoles,
      fullName: reqRecord.fullName || targetUser.fullName,
      phone: reqRecord.phone ?? targetUser.phone,
      updatedAt: new Date(),
    })
    .where(eq(users.id, targetUser.id))
    .returning();
  const updatedUser = {
    ...updatedUsers[0],
    approvedRoles: nextApprovedRoles,
  };

  let clinicId: string | null = null;
  if (reqRecord.clinicName.trim()) {
    const clinicRows = await db
      .insert(clinics)
      .values({
        name: reqRecord.clinicName.trim(),
        address: reqRecord.clinicAddress ?? null,
        city: reqRecord.city ?? null,
        phone: reqRecord.phone ?? null,
        email: reqRecord.email,
        licenseNumber: reqRecord.licenseNumber,
        verificationStatus: nextVerificationStatus,
      })
      .returning();
    clinicId = clinicRows[0]?.id ?? null;
  }

  const existingVetRows = await db
    .select()
    .from(veterinarians)
    .where(eq(veterinarians.userId, targetUser.id))
    .limit(1);

  let vetId = existingVetRows[0]?.id ?? null;
  if (!vetId) {
    const insertedVet = await db
      .insert(veterinarians)
      .values({
        userId: targetUser.id,
        clinicId,
        licenseNumber: reqRecord.licenseNumber,
        specialization: reqRecord.specialization,
        yearsExperience: reqRecord.yearsExperience,
        bio: reqRecord.bio ?? null,
        verificationStatus: nextVerificationStatus,
        verifiedAt: nextVerificationStatus === 'verified' ? new Date() : null,
      })
      .returning();
    vetId = insertedVet[0]?.id ?? null;
  } else {
    await db
      .update(veterinarians)
      .set({
        clinicId: clinicId ?? existingVetRows[0].clinicId,
        licenseNumber: reqRecord.licenseNumber,
        specialization: reqRecord.specialization,
        yearsExperience: reqRecord.yearsExperience,
        bio: reqRecord.bio ?? null,
        verificationStatus: nextVerificationStatus,
        verifiedAt: nextVerificationStatus === 'verified' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(veterinarians.id, vetId));
  }

  const existingVpRows = await db
    .select()
    .from(veterinarianProfiles)
    .where(
      or(
        eq(veterinarianProfiles.firebaseUid, targetUser.firebaseUid),
        eq(veterinarianProfiles.userId, targetUser.id),
      ),
    )
    .limit(1);

  let vetProfile;
  if (!existingVpRows[0]) {
    const insertedVp = await db
      .insert(veterinarianProfiles)
      .values({
        userId: targetUser.id,
        veterinarianId: vetId,
        firebaseUid: targetUser.firebaseUid,
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        phone: updatedUser.phone,
        qualification: reqRecord.qualification ?? null,
        specialization: reqRecord.specialization,
        yearsExperience: reqRecord.yearsExperience,
        licenseNumber: reqRecord.licenseNumber,
        clinicName: reqRecord.clinicName,
        clinicAddress: reqRecord.clinicAddress ?? null,
        city: reqRecord.city ?? null,
        bio: reqRecord.bio ?? null,
        verificationStatus: nextVerificationStatus,
        verifiedByAdminUid: nextVerificationStatus === 'verified' ? params.adminUser.firebaseUid : null,
        verifiedAt: nextVerificationStatus === 'verified' ? new Date() : null,
      })
      .returning();
    vetProfile = insertedVp[0];
  } else {
    const updatedVp = await db
      .update(veterinarianProfiles)
      .set({
        veterinarianId: vetId,
        fullName: updatedUser.fullName,
        phone: updatedUser.phone,
        qualification: reqRecord.qualification ?? null,
        specialization: reqRecord.specialization,
        yearsExperience: reqRecord.yearsExperience,
        licenseNumber: reqRecord.licenseNumber,
        clinicName: reqRecord.clinicName,
        clinicAddress: reqRecord.clinicAddress ?? null,
        city: reqRecord.city ?? null,
        bio: reqRecord.bio ?? null,
        verificationStatus: nextVerificationStatus,
        rejectionReason: null,
        infoRequestedReason: null,
        reverificationRequired: false,
        verifiedByAdminUid: nextVerificationStatus === 'verified' ? params.adminUser.firebaseUid : null,
        verifiedAt: nextVerificationStatus === 'verified' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(veterinarianProfiles.id, existingVpRows[0].id))
      .returning();
    vetProfile = updatedVp[0];
  }

  const approvedRows = await db
    .update(roleChangeRequests)
    .set({
      status: 'approved',
      reviewNotes: trimmedNotes,
      reviewedByAdminUid: params.adminUser.firebaseUid,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(roleChangeRequests.id, reqRecord.id))
    .returning();

  await db.insert(userAccountHistory).values({
    targetUserId: targetUser.id,
    actorUserId: params.adminUser.id,
    actorFirebaseUid: params.adminUser.firebaseUid,
    actorRole: 'admin',
    previousRole: targetUser.role,
    newRole: 'veterinarian',
    previousStatus: targetUser.accountStatus,
    newStatus: updatedUser.accountStatus,
    reason:
      trimmedNotes ||
      `Approved Veterinarian role-change request (${nextVerificationStatus})`,
    requestId: params.traceRequestId ?? null,
  });

  await db.insert(platformAuditLogs).values({
    actorUserId: params.adminUser.id,
    actorFirebaseUid: params.adminUser.firebaseUid,
    actorRole: 'admin',
    action: 'vet_role_change_approved',
    affectedEntity: 'role_change_request',
    entityId: reqRecord.id,
    summary: `Approved Veterinarian role transition for ${updatedUser.email} (verification: ${nextVerificationStatus}).`,
    requestId: params.traceRequestId ?? null,
  });

  await db.insert(notifications).values({
    userId: targetUser.id,
    title:
      nextVerificationStatus === 'verified'
        ? 'Veterinarian Portal Access Activated'
        : 'Veterinarian Role Approved — Verification Pending',
    message:
      nextVerificationStatus === 'verified'
        ? 'Your Veterinarian onboarding request has been approved and verified. Open the Veterinarian Portal or switch workspaces anytime.'
        : 'Your account now has Veterinarian Portal access (pending credential verification). Upload your documents inside My Profile while keeping your Pet Owner records intact.',
    category: 'verification',
    actionUrl: '/dashboard/vet',
  });

  return { request: approvedRows[0], user: updatedUser, vetProfile };
}

export async function switchUserActiveRole(
  user: UserRecord,
  targetRole: UserRole,
  traceRequestId?: string | null,
) {
  if (user.accountStatus === 'suspended') {
    throw new RoleChangeRequestError('Your account is suspended.', 403);
  }

  const effectiveApprovedRoles = await getEffectiveApprovedRolesForUser(user);
  if (!effectiveApprovedRoles.includes(targetRole)) {
    throw new RoleChangeRequestError(
      'You do not have approved access to switch to this workspace role.',
      403,
    );
  }

  if (user.role !== targetRole || JSON.stringify(user.approvedRoles ?? []) !== JSON.stringify(effectiveApprovedRoles)) {
    await db
      .update(users)
      .set({
        role: targetRole,
        approvedRoles: effectiveApprovedRoles,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    if (user.role !== targetRole) {
      await db.insert(platformAuditLogs).values({
        actorUserId: user.id,
        actorFirebaseUid: user.firebaseUid,
        actorRole: targetRole,
        action: 'workspace_role_switched',
        affectedEntity: 'user',
        entityId: user.id,
        summary: `Switched active workspace from ${user.role} to ${targetRole}.`,
        requestId: traceRequestId ?? null,
        metadata: {
          previousRole: user.role,
          newRole: targetRole,
          approvedRoles: effectiveApprovedRoles,
        },
      });
    }
  }

  return await getUserWithRoleDetails(user.firebaseUid);
}
