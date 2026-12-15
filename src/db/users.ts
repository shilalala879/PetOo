import { and, desc, eq, sql } from 'drizzle-orm';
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

export interface SyncUserInput {
  firebaseUid: string;
  email: string;
  emailVerified: boolean;
  fullName?: string;
  avatarUrl?: string;
  requestedRole?: PublicRegistrableRole;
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

export async function syncAuthenticatedUser(input: SyncUserInput) {
  try {
    const normalizedEmail = input.email.trim().toLowerCase();
    const isConfiguredAdmin =
      input.emailVerified && isConfiguredAdminEmail(normalizedEmail);

    const existing = await getUserByFirebaseUid(input.firebaseUid);

    if (!existing) {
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
            ? 'Your PetOo account is ready. Phase 2 pet profiles and care tools are queued next.'
            : assignedRole === 'admin'
              ? 'Administrator console access is active.'
              : 'Your partner profile is saved and queued for administrator verification.',
        category: 'onboarding',
        actionUrl: '/dashboard',
      });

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

    const updated = await db
      .update(users)
      .set({
        email: input.email,
        emailVerified: input.emailVerified,
        ...(isConfiguredAdmin && existing.role !== 'admin' ? { role: 'admin' as UserRole } : {}),
        ...(input.avatarUrl && !existing.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.firebaseUid, input.firebaseUid))
      .returning();

    return await getUserWithRoleDetails(updated[0].firebaseUid);
  } catch (error) {
    if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) {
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

    let veterinarianProfile = null;
    let businessProfile = null;

    if (user.role === 'veterinarian') {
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

    if (user.role === 'business_owner') {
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

    const userNotifications = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(10);

    return {
      user,
      veterinarianProfile,
      businessProfile,
      businessStaffMembership,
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

    const rows = await db
      .update(users)
      .set({
        ...(updates.role ? { role: updates.role } : {}),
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
