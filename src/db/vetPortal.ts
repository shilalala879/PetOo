import { and, desc, eq, ne, sql } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from './index.ts';
import {
  appointments,
  clinics,
  consultations,
  medicalRecordAuditLogs,
  notifications,
  petPhotos,
  pets,
  users,
  veterinarianAvailability,
  veterinarianDocuments,
  veterinarianPatientAccess,
  veterinarianProfiles,
  veterinarianReviews,
  veterinarians,
} from './schema.ts';
import { getUserByFirebaseUid, syncAuthenticatedUser } from './users.ts';
import { createSignedMediaUrl, deletePetMediaObject } from '../lib/storage.ts';
import { addDaysToDateStr, validateTimezone } from './care.ts';
import {
  geocodeAddressServer,
  isValidCoordinatePair,
} from '../lib/googleMapsServer.ts';

export type VetVerificationStatus = 'pending' | 'verified' | 'rejected' | 'requires_info';

const vetSlotLocks = new Map<string, Promise<unknown>>();

async function withVetDateLock<T>(
  veterinarianProfileId: string,
  appointmentDate: string,
  fn: (tx: typeof db) => Promise<T>,
): Promise<T> {
  const key = `${veterinarianProfileId}:${appointmentDate}`;
  const prev = vetSlotLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  vetSlotLocks.set(key, prev.then(() => current));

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
    if (vetSlotLocks.get(key) === current) {
      vetSlotLocks.delete(key);
    }
  }
}

export class PortalAuthorizationError extends Error {
  readonly statusCode = 403;
  constructor(message = 'You do not have permission to access this resource.') {
    super(message);
    this.name = 'PortalAuthorizationError';
  }
}

export class PortalNotFoundError extends Error {
  readonly statusCode = 404;
  constructor(message = 'Requested record was not found.') {
    super(message);
    this.name = 'PortalNotFoundError';
  }
}

export class PortalValidationError extends Error {
  readonly statusCode = 400;
  constructor(message = 'Invalid input parameters.') {
    super(message);
    this.name = 'PortalValidationError';
  }
}

export class PortalConflictError extends Error {
  readonly statusCode = 409;
  constructor(message = 'Scheduling conflict detected.') {
    super(message);
    this.name = 'PortalConflictError';
  }
}

export function normalizeHhMm(timeStr: string): string {
  const parts = timeStr.trim().split(':');
  const h = String(Number(parts[0] ?? 0)).padStart(2, '0');
  const m = String(Number(parts[1] ?? 0)).padStart(2, '0');
  return `${h}:${m}`;
}

export function timeToMinutes(timeStr: string): number {
  const [hStr, mStr] = normalizeHhMm(timeStr).split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function minutesToHhMm(totalMins: number): string {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export async function createPortalNotification(params: {
  userId: string;
  title: string;
  message: string;
  category: string;
  actionUrl?: string | null;
}) {
  try {
    await db.insert(notifications).values({
      userId: params.userId,
      title: params.title.slice(0, 140),
      message: params.message.slice(0, 500),
      category: params.category.slice(0, 60),
      isRead: false,
      actionUrl: params.actionUrl ?? null,
    });
  } catch (err) {
    console.error('Non-fatal notification insert error:', err);
  }
}

export async function appendMedicalAuditLog(params: {
  actorFirebaseUid: string;
  actorRole: 'pet_owner' | 'veterinarian' | 'admin';
  entityType: string;
  entityId: string;
  petId?: string | null;
  action: string;
  summary: string;
}) {
  await db.insert(medicalRecordAuditLogs).values({
    actorFirebaseUid: params.actorFirebaseUid,
    actorRole: params.actorRole,
    entityType: params.entityType,
    entityId: params.entityId,
    petId: params.petId ?? null,
    action: params.action,
    summary: params.summary.slice(0, 500),
  });
}

export async function ensureOwnerUserForPortal(decodedToken: DecodedIdToken) {
  const existing = await getUserByFirebaseUid(decodedToken.uid);
  if (existing) {
    if (existing.accountStatus === 'suspended') {
      throw new PortalAuthorizationError('Your account has been suspended. Please contact support.');
    }
    if (existing.role !== 'pet_owner' && existing.role !== 'admin') {
      throw new PortalAuthorizationError('This action requires a Pet Owner account.');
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
    throw new Error('Unable to register owner user profile.');
  }
  return synced.user;
}

export async function ensureVetUserForPortal(
  decodedToken: DecodedIdToken,
  allowCreateAsPendingVet = false,
) {
  let user = await getUserByFirebaseUid(decodedToken.uid);
  if (!user && allowCreateAsPendingVet) {
    const synced = await syncAuthenticatedUser({
      firebaseUid: decodedToken.uid,
      email: decodedToken.email ?? `${decodedToken.uid}@petoo.local`,
      emailVerified: Boolean(decodedToken.email_verified),
      fullName: (decodedToken.name as string | undefined) || undefined,
      avatarUrl: decodedToken.picture,
      requestedRole: 'veterinarian',
    });
    user = synced?.user ?? null;
  }

  if (!user) {
    throw new PortalAuthorizationError('Veterinarian account is not registered.');
  }
  if (user.accountStatus === 'suspended') {
    throw new PortalAuthorizationError('Your account has been suspended. Please contact support.');
  }
  if (user.role !== 'veterinarian') {
    throw new PortalAuthorizationError('This workspace is restricted to registered veterinarians.');
  }

  return user;
}

async function getOrProvisionVetProfile(user: typeof users.$inferSelect) {
  const existingRows = await db
    .select()
    .from(veterinarianProfiles)
    .where(eq(veterinarianProfiles.firebaseUid, user.firebaseUid))
    .limit(1);

  if (existingRows[0]) {
    return existingRows[0];
  }

  const legacyVets = await db
    .select()
    .from(veterinarians)
    .where(eq(veterinarians.userId, user.id))
    .limit(1);

  const legacyVet = legacyVets[0] ?? null;
  let legacyClinic: typeof clinics.$inferSelect | null = null;
  if (legacyVet?.clinicId) {
    const clinicRows = await db
      .select()
      .from(clinics)
      .where(eq(clinics.id, legacyVet.clinicId))
      .limit(1);
    legacyClinic = clinicRows[0] ?? null;
  }

  let legacyVetId = legacyVet?.id ?? null;

  if (!legacyVetId) {
    const insertedVet = await db
      .insert(veterinarians)
      .values({
        userId: user.id,
        verificationStatus: 'pending',
        specialization: 'General Companion Medicine',
      })
      .returning();
    legacyVetId = insertedVet[0]?.id ?? null;
  }

  const inserted = await db
    .insert(veterinarianProfiles)
    .values({
      userId: user.id,
      veterinarianId: legacyVetId,
      firebaseUid: user.firebaseUid,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      specialization: legacyVet?.specialization || 'General Companion Medicine',
      yearsExperience: legacyVet?.yearsExperience ?? 0,
      licenseNumber: legacyVet?.licenseNumber ?? null,
      clinicName: legacyClinic?.name ?? null,
      city: legacyClinic?.city ?? null,
      bio: legacyVet?.bio ?? null,
      verificationStatus: 'pending',
    })
    .returning();

  return inserted[0];
}

export async function requireVerifiedVetProfile(decodedToken: DecodedIdToken) {
  const user = await ensureVetUserForPortal(decodedToken, false);
  const vetProfile = await getOrProvisionVetProfile(user);
  if (vetProfile.verificationStatus !== 'verified') {
    throw new PortalAuthorizationError(
      vetProfile.verificationStatus === 'rejected'
        ? 'Your veterinarian verification was declined. Update your credentials and submit for re-review before accessing clinical tools.'
        : vetProfile.verificationStatus === 'requires_info'
          ? 'An administrator requested additional credential details. Update your profile or upload supporting documents to complete verification.'
          : 'Your veterinarian account is pending administrator verification. Clinical tools, patient charts, consultations, and prescriptions unlock after approval.',
    );
  }
  return { user, vetProfile };
}

async function serializeVetProfile(
  profile: typeof veterinarianProfiles.$inferSelect,
  includeDocs = false,
  accountStatus?: 'active' | 'pending_verification' | 'suspended',
) {
  const profilePhotoUrl = profile.profilePhotoPath
    ? await createSignedMediaUrl(profile.profilePhotoPath)
    : null;

  let resolvedAccountStatus = accountStatus;
  if (!resolvedAccountStatus) {
    const userRow = await db
      .select({ accountStatus: users.accountStatus })
      .from(users)
      .where(eq(users.id, profile.userId))
      .limit(1);
    resolvedAccountStatus = userRow[0]?.accountStatus ?? 'active';
  }

  let documents: Array<{
    id: string;
    documentCategory: string;
    documentName: string;
    mimeType: string;
    byteSize: number;
    signedUrl: string;
    createdAt: string;
  }> = [];

  if (includeDocs) {
    const docRows = await db
      .select()
      .from(veterinarianDocuments)
      .where(eq(veterinarianDocuments.veterinarianProfileId, profile.id))
      .orderBy(desc(veterinarianDocuments.createdAt));

    documents = await Promise.all(
      docRows.map(async (d) => ({
        id: d.id,
        documentCategory: d.documentCategory,
        documentName: d.documentName,
        mimeType: d.mimeType,
        byteSize: d.byteSize,
        signedUrl: await createSignedMediaUrl(d.storagePath),
        createdAt: d.createdAt.toISOString(),
      })),
    );
  }

  return {
    id: profile.id,
    userId: profile.userId,
    veterinarianId: profile.veterinarianId,
    firebaseUid: profile.firebaseUid,
    fullName: profile.fullName,
    email: profile.email,
    phone: profile.phone,
    qualification: profile.qualification,
    specialization: profile.specialization,
    yearsExperience: profile.yearsExperience,
    licenseNumber: profile.licenseNumber,
    clinicName: profile.clinicName,
    clinicAddress: profile.clinicAddress,
    city: profile.city,
    postalCode: profile.postalCode ?? null,
    latitude: profile.latitude ?? null,
    longitude: profile.longitude ?? null,
    googlePlaceId: profile.googlePlaceId ?? null,
    geocodedAt: profile.geocodedAt ? profile.geocodedAt.toISOString() : null,
    geocodeSource: profile.geocodeSource ?? null,
    profilePhotoUrl,
    bio: profile.bio,
    consultationFeeCents: profile.consultationFeeCents,
    currency: profile.currency,
    supportedCategories: profile.supportedCategories ?? [],
    verificationStatus: profile.verificationStatus as VetVerificationStatus,
    rejectionReason: profile.rejectionReason,
    infoRequestedReason: profile.infoRequestedReason ?? null,
    reverificationRequired: Boolean(profile.reverificationRequired),
    accountStatus: resolvedAccountStatus,
    verifiedAt: profile.verifiedAt ? profile.verifiedAt.toISOString() : null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
    ...(includeDocs ? { documents } : {}),
  };
}

// ============================================================================
// VETERINARIAN ONBOARDING & PROFILE
// ============================================================================

export async function getVetPortalMe(decodedToken: DecodedIdToken) {
  const user = await ensureVetUserForPortal(decodedToken, false);
  const vetProfile = await getOrProvisionVetProfile(user);
  return {
    user,
    profile: await serializeVetProfile(vetProfile, true),
  };
}

export interface VetOnboardingInput {
  fullName: string;
  email?: string;
  phone?: string | null;
  qualification?: string | null;
  specialization: string;
  yearsExperience: number;
  licenseNumber: string;
  clinicName: string;
  clinicAddress?: string | null;
  city?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googlePlaceId?: string | null;
  bio?: string | null;
  consultationFeeCents?: number | null;
  currency?: string;
  supportedCategories?: string[];
}

export async function upsertVetOnboardingProfile(
  decodedToken: DecodedIdToken,
  input: VetOnboardingInput,
) {
  const user = await ensureVetUserForPortal(decodedToken, false);
  const existing = await getOrProvisionVetProfile(user);

  const normalizedIncomingLicense = input.licenseNumber.trim();
  const normalizedExistingLicense = (existing.licenseNumber ?? '').trim();
  const normalizedIncomingQualification =
    input.qualification !== undefined
      ? (input.qualification?.trim() || '')
      : (existing.qualification ?? '').trim();
  const normalizedExistingQualification = (existing.qualification ?? '').trim();
  const normalizedIncomingClinic = input.clinicName.trim();
  const normalizedExistingClinic = (existing.clinicName ?? '').trim();

  const credentialChanged =
    normalizedIncomingLicense !== normalizedExistingLicense ||
    normalizedIncomingQualification !== normalizedExistingQualification ||
    normalizedIncomingClinic !== normalizedExistingClinic;

  const triggerReverification = existing.verificationStatus === 'verified' && credentialChanged;
  const resubmittedFromReview =
    existing.verificationStatus === 'rejected' || existing.verificationStatus === 'requires_info';

  const nextStatus: VetVerificationStatus =
    triggerReverification || resubmittedFromReview
      ? 'pending'
      : (existing.verificationStatus as VetVerificationStatus);

  await db
    .update(users)
    .set({
      fullName: input.fullName.trim(),
      ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  if (existing.veterinarianId) {
    await db
      .update(veterinarians)
      .set({
        licenseNumber: normalizedIncomingLicense,
        specialization: input.specialization.trim(),
        yearsExperience: input.yearsExperience,
        bio: input.bio?.trim() || null,
        verificationStatus: nextStatus === 'requires_info' ? 'pending' : nextStatus,
        ...(triggerReverification ? { verifiedAt: null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(veterinarians.id, existing.veterinarianId));
  }

  const nextClinicAddress =
    input.clinicAddress !== undefined ? input.clinicAddress?.trim() || null : existing.clinicAddress;
  const nextCity = input.city !== undefined ? input.city?.trim() || null : existing.city;
  const nextPostalCode =
    input.postalCode !== undefined ? input.postalCode?.trim() || null : existing.postalCode ?? null;

  let nextLat =
    input.latitude !== undefined
      ? (isValidCoordinatePair(input.latitude, input.longitude) ? input.latitude : null)
      : existing.latitude ?? null;
  let nextLng =
    input.longitude !== undefined
      ? (isValidCoordinatePair(input.latitude, input.longitude) ? input.longitude : null)
      : existing.longitude ?? null;
  let nextPlaceId =
    input.googlePlaceId !== undefined
      ? input.googlePlaceId?.trim() || null
      : existing.googlePlaceId ?? null;
  let nextGeocodedAt = existing.geocodedAt ?? null;
  let nextGeocodeSource = existing.geocodeSource ?? null;

  if (input.latitude !== undefined && isValidCoordinatePair(input.latitude, input.longitude)) {
    nextGeocodedAt = new Date();
    nextGeocodeSource = 'provider_manual';
  } else {
    const locationChanged =
      nextClinicAddress !== (existing.clinicAddress ?? null) ||
      nextCity !== (existing.city ?? null) ||
      nextPostalCode !== (existing.postalCode ?? null);

    if ((locationChanged || !isValidCoordinatePair(nextLat, nextLng)) && (nextClinicAddress || nextCity || nextPostalCode)) {
      const geoQuery = [nextClinicAddress, nextCity, nextPostalCode].filter(Boolean).join(', ');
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
          // Non-fatal: onboarding save proceeds even if geocoding is unavailable
        }
      }
    }
  }

  const updatedRows = await db
    .update(veterinarianProfiles)
    .set({
      fullName: input.fullName.trim(),
      email: (input.email?.trim() || decodedToken.email || existing.email).toLowerCase(),
      phone: input.phone !== undefined ? input.phone?.trim() || null : existing.phone,
      qualification:
        input.qualification !== undefined ? input.qualification?.trim() || null : existing.qualification,
      specialization: input.specialization.trim(),
      yearsExperience: Math.max(0, Math.min(80, Math.floor(input.yearsExperience))),
      licenseNumber: normalizedIncomingLicense,
      clinicName: normalizedIncomingClinic,
      clinicAddress: nextClinicAddress,
      city: nextCity,
      postalCode: nextPostalCode,
      latitude: nextLat,
      longitude: nextLng,
      googlePlaceId: nextPlaceId,
      geocodedAt: nextGeocodedAt,
      geocodeSource: nextGeocodeSource,
      bio: input.bio !== undefined ? input.bio?.trim() || null : existing.bio,
      consultationFeeCents:
        input.consultationFeeCents !== undefined
          ? input.consultationFeeCents
          : existing.consultationFeeCents,
      currency: input.currency?.trim().toUpperCase() || existing.currency || 'USD',
      supportedCategories:
        input.supportedCategories && input.supportedCategories.length > 0
          ? input.supportedCategories
          : existing.supportedCategories,
      verificationStatus: nextStatus,
      ...(triggerReverification
        ? {
            reverificationRequired: true,
            verifiedAt: null,
            verifiedByAdminUid: null,
          }
        : {}),
      ...(resubmittedFromReview
        ? {
            rejectionReason: null,
            infoRequestedReason: null,
            reverificationRequired: false,
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(veterinarianProfiles.id, existing.id))
    .returning();

  if (triggerReverification) {
    await appendMedicalAuditLog({
      actorFirebaseUid: user.firebaseUid,
      actorRole: 'veterinarian',
      entityType: 'veterinarian_profile',
      entityId: existing.id,
      action: 'reverification_triggered',
      summary: 'Verified veterinarian modified license, qualification, or clinic credentials; status returned to pending review.',
    });
    await createPortalNotification({
      userId: user.id,
      title: 'Credential Change Submitted for Re-Verification',
      message:
        'Because your license, qualification, or clinic credentials changed, your profile was returned to pending review until an administrator re-approves.',
      category: 'verification',
      actionUrl: '/dashboard/vet',
    });
  } else if (resubmittedFromReview) {
    await appendMedicalAuditLog({
      actorFirebaseUid: user.firebaseUid,
      actorRole: 'veterinarian',
      entityType: 'veterinarian_profile',
      entityId: existing.id,
      action: 'resubmitted_for_verification',
      summary: 'Veterinarian updated onboarding profile and resubmitted for administrator review.',
    });
  }

  return serializeVetProfile(updatedRows[0], true, user.accountStatus);
}

export async function setVetProfilePhoto(
  decodedToken: DecodedIdToken,
  storagePath: string,
) {
  const user = await ensureVetUserForPortal(decodedToken, true);
  const existing = await getOrProvisionVetProfile(user);

  if (existing.profilePhotoPath && existing.profilePhotoPath !== storagePath) {
    await deletePetMediaObject(existing.profilePhotoPath);
  }

  const updatedRows = await db
    .update(veterinarianProfiles)
    .set({
      profilePhotoPath: storagePath,
      updatedAt: new Date(),
    })
    .where(eq(veterinarianProfiles.id, existing.id))
    .returning();

  return serializeVetProfile(updatedRows[0], true, user.accountStatus);
}

export async function addVetCredentialDocument(
  decodedToken: DecodedIdToken,
  params: {
    documentCategory: 'qualification' | 'license' | 'profile_photo' | 'other';
    documentName: string;
    storagePath: string;
    mimeType: string;
    byteSize: number;
  },
) {
  const user = await ensureVetUserForPortal(decodedToken, true);
  const existing = await getOrProvisionVetProfile(user);

  const inserted = await db
    .insert(veterinarianDocuments)
    .values({
      veterinarianProfileId: existing.id,
      ownerFirebaseUid: user.firebaseUid,
      documentCategory: params.documentCategory,
      documentName: params.documentName,
      storagePath: params.storagePath,
      mimeType: params.mimeType,
      byteSize: params.byteSize,
    })
    .returning();

  const isCredentialDoc =
    params.documentCategory === 'license' || params.documentCategory === 'qualification';
  let reverificationTriggered = false;

  if (isCredentialDoc && existing.verificationStatus === 'verified') {
    reverificationTriggered = true;
    await db
      .update(veterinarianProfiles)
      .set({
        verificationStatus: 'pending',
        reverificationRequired: true,
        verifiedAt: null,
        verifiedByAdminUid: null,
        updatedAt: new Date(),
      })
      .where(eq(veterinarianProfiles.id, existing.id));

    if (existing.veterinarianId) {
      await db
        .update(veterinarians)
        .set({ verificationStatus: 'pending', verifiedAt: null, updatedAt: new Date() })
        .where(eq(veterinarians.id, existing.veterinarianId));
    }

    await appendMedicalAuditLog({
      actorFirebaseUid: user.firebaseUid,
      actorRole: 'veterinarian',
      entityType: 'veterinarian_profile',
      entityId: existing.id,
      action: 'reverification_triggered',
      summary: `Uploaded new ${params.documentCategory} document (${params.documentName}); verification returned to pending review.`,
    });
  } else if (
    existing.verificationStatus === 'requires_info' ||
    existing.verificationStatus === 'rejected'
  ) {
    await db
      .update(veterinarianProfiles)
      .set({
        verificationStatus: 'pending',
        infoRequestedReason: null,
        rejectionReason: null,
        updatedAt: new Date(),
      })
      .where(eq(veterinarianProfiles.id, existing.id));
  }

  const docRow = inserted[0];
  return {
    id: docRow.id,
    documentCategory: docRow.documentCategory,
    documentName: docRow.documentName,
    mimeType: docRow.mimeType,
    byteSize: docRow.byteSize,
    signedUrl: await createSignedMediaUrl(docRow.storagePath),
    createdAt: docRow.createdAt.toISOString(),
    reverificationTriggered,
  };
}

export async function deleteVetCredentialDocument(
  decodedToken: DecodedIdToken,
  docId: string,
) {
  const user = await ensureVetUserForPortal(decodedToken, false);
  const rows = await db
    .select()
    .from(veterinarianDocuments)
    .where(
      and(
        eq(veterinarianDocuments.id, docId),
        eq(veterinarianDocuments.ownerFirebaseUid, user.firebaseUid),
      ),
    )
    .limit(1);

  if (!rows[0]) {
    return null;
  }

  const doc = rows[0];
  await deletePetMediaObject(doc.storagePath);
  await db.delete(veterinarianDocuments).where(eq(veterinarianDocuments.id, docId));

  let reverificationTriggered = false;
  if (doc.documentCategory === 'license' || doc.documentCategory === 'qualification') {
    const profileRows = await db
      .select()
      .from(veterinarianProfiles)
      .where(eq(veterinarianProfiles.id, doc.veterinarianProfileId))
      .limit(1);
    const profile = profileRows[0];
    if (profile && profile.verificationStatus === 'verified') {
      reverificationTriggered = true;
      await db
        .update(veterinarianProfiles)
        .set({
          verificationStatus: 'pending',
          reverificationRequired: true,
          verifiedAt: null,
          verifiedByAdminUid: null,
          updatedAt: new Date(),
        })
        .where(eq(veterinarianProfiles.id, profile.id));

      if (profile.veterinarianId) {
        await db
          .update(veterinarians)
          .set({ verificationStatus: 'pending', verifiedAt: null, updatedAt: new Date() })
          .where(eq(veterinarians.id, profile.veterinarianId));
      }

      await appendMedicalAuditLog({
        actorFirebaseUid: user.firebaseUid,
        actorRole: 'veterinarian',
        entityType: 'veterinarian_profile',
        entityId: profile.id,
        action: 'reverification_triggered',
        summary: `Removed verified ${doc.documentCategory} document (${doc.documentName}); verification returned to pending review.`,
      });
    }
  }

  return { deleted: true, reverificationTriggered };
}

// ============================================================================
// ADMIN VERIFICATION (PostgreSQL Authoritative)
// ============================================================================

export async function listVetVerificationsForAdmin() {
  const [profiles, allUsers] = await Promise.all([
    db
      .select()
      .from(veterinarianProfiles)
      .orderBy(desc(veterinarianProfiles.createdAt)),
    db.select().from(users),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  return Promise.all(
    profiles.map((p) =>
      serializeVetProfile(p, true, userMap.get(p.userId)?.accountStatus ?? 'active'),
    ),
  );
}

export async function adminSetVetVerificationStatus(params: {
  profileId: string;
  adminFirebaseUid: string;
  status: VetVerificationStatus;
  rejectionReason?: string | null;
}) {
  const existingRows = await db
    .select()
    .from(veterinarianProfiles)
    .where(eq(veterinarianProfiles.id, params.profileId))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) return null;

  const trimmedReason = params.rejectionReason?.trim() || null;

  const updatedRows = await db
    .update(veterinarianProfiles)
    .set({
      verificationStatus: params.status,
      rejectionReason:
        params.status === 'rejected' ? trimmedReason || 'Credentials require revision' : null,
      infoRequestedReason:
        params.status === 'requires_info'
          ? trimmedReason || 'Please provide updated license or qualification documentation.'
          : null,
      reverificationRequired: params.status === 'verified' ? false : existing.reverificationRequired,
      verifiedByAdminUid: params.status === 'verified' ? params.adminFirebaseUid : null,
      verifiedAt: params.status === 'verified' ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(veterinarianProfiles.id, existing.id))
    .returning();

  if (existing.veterinarianId) {
    await db
      .update(veterinarians)
      .set({
        verificationStatus: params.status === 'requires_info' ? 'pending' : params.status,
        verifiedAt: params.status === 'verified' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(veterinarians.id, existing.veterinarianId));
  }

  await appendMedicalAuditLog({
    actorFirebaseUid: params.adminFirebaseUid,
    actorRole: 'admin',
    entityType: 'veterinarian_profile',
    entityId: existing.id,
    action: `verification_${params.status}`,
    summary: `Admin set verification status to ${params.status}${
      trimmedReason ? `: ${trimmedReason}` : ''
    }`,
  });

  await createPortalNotification({
    userId: existing.userId,
    title:
      params.status === 'verified'
        ? 'Veterinarian Credentials Verified'
        : params.status === 'rejected'
          ? 'Verification Declined'
          : params.status === 'requires_info'
            ? 'Additional Verification Details Requested'
            : 'Verification Status Updated',
    message:
      params.status === 'verified'
        ? 'Your PetOo veterinarian profile is now verified. Patient management, consultations, prescriptions, and appointment scheduling are active.'
        : params.status === 'rejected'
          ? `Your verification update requires revision: ${trimmedReason || 'Please review your clinic and license details.'}`
          : params.status === 'requires_info'
            ? `Administrator note: ${trimmedReason || 'Please upload clear license and qualification documents.'}`
            : 'Your veterinarian verification status was returned to pending review.',
    category: 'verification',
    actionUrl: '/dashboard/vet',
  });

  return serializeVetProfile(updatedRows[0], true);
}

export async function adminSuspendVetAccount(params: {
  profileId: string;
  adminFirebaseUid: string;
  suspended: boolean;
  reason?: string | null;
}) {
  const existingRows = await db
    .select()
    .from(veterinarianProfiles)
    .where(eq(veterinarianProfiles.id, params.profileId))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) return null;

  const nextAccountStatus = params.suspended ? 'suspended' : 'active';
  await db
    .update(users)
    .set({
      accountStatus: nextAccountStatus,
      updatedAt: new Date(),
    })
    .where(eq(users.id, existing.userId));

  await appendMedicalAuditLog({
    actorFirebaseUid: params.adminFirebaseUid,
    actorRole: 'admin',
    entityType: 'veterinarian_profile',
    entityId: existing.id,
    action: params.suspended ? 'account_suspended' : 'account_reactivated',
    summary: params.suspended
      ? `Administrator suspended veterinarian access${params.reason?.trim() ? `: ${params.reason.trim()}` : ''}`
      : 'Administrator reactivated veterinarian access.',
  });

  await createPortalNotification({
    userId: existing.userId,
    title: params.suspended
      ? 'Veterinarian Portal Access Suspended'
      : 'Veterinarian Portal Access Reactivated',
    message: params.suspended
      ? `Your veterinarian access was suspended${params.reason?.trim() ? `: ${params.reason.trim()}` : '.'}`
      : 'Your veterinarian account access has been restored by an administrator.',
    category: 'verification',
    actionUrl: '/dashboard/vet',
  });

  return serializeVetProfile(existing, true, nextAccountStatus);
}

export async function listVetVerificationHistory(profileId: string) {
  const rows = await db
    .select()
    .from(medicalRecordAuditLogs)
    .where(
      and(
        eq(medicalRecordAuditLogs.entityType, 'veterinarian_profile'),
        eq(medicalRecordAuditLogs.entityId, profileId),
      ),
    )
    .orderBy(desc(medicalRecordAuditLogs.createdAt))
    .limit(40);

  return rows.map((r) => ({
    id: r.id,
    actorFirebaseUid: r.actorFirebaseUid,
    actorRole: r.actorRole,
    action: r.action,
    summary: r.summary,
    createdAt: r.createdAt.toISOString(),
  }));
}

// ============================================================================
// PUBLIC / OWNER VERIFIED VETERINARIAN DIRECTORY
// ============================================================================

export async function listVerifiedVeterinarians(filters?: {
  search?: string;
  city?: string;
  specialization?: string;
  category?: string;
}) {
  const verifiedRows = await db
    .select()
    .from(veterinarianProfiles)
    .where(eq(veterinarianProfiles.verificationStatus, 'verified'))
    .orderBy(desc(veterinarianProfiles.verifiedAt));

  const allReviews = await db.select().from(veterinarianReviews);
  const allAvailability = await db
    .select()
    .from(veterinarianAvailability)
    .where(eq(veterinarianAvailability.isAvailable, true));

  const reviewStats = new Map<string, { sum: number; count: number }>();
  for (const r of allReviews) {
    const prev = reviewStats.get(r.veterinarianProfileId) ?? { sum: 0, count: 0 };
    prev.sum += r.rating;
    prev.count += 1;
    reviewStats.set(r.veterinarianProfileId, prev);
  }

  const slotCounts = new Map<string, number>();
  for (const s of allAvailability) {
    slotCounts.set(s.veterinarianProfileId, (slotCounts.get(s.veterinarianProfileId) ?? 0) + 1);
  }

  const searchLower = filters?.search?.trim().toLowerCase() ?? '';
  const cityLower = filters?.city?.trim().toLowerCase() ?? '';
  const specLower = filters?.specialization?.trim().toLowerCase() ?? '';
  const categoryFilter = filters?.category?.trim() ?? '';

  const filtered = verifiedRows.filter((v) => {
    if (searchLower) {
      const hay = `${v.fullName} ${v.specialization} ${v.clinicName ?? ''} ${v.city ?? ''} ${v.qualification ?? ''}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    if (cityLower && !(v.city ?? '').toLowerCase().includes(cityLower)) return false;
    if (specLower && !v.specialization.toLowerCase().includes(specLower)) return false;
    if (categoryFilter && !(v.supportedCategories ?? []).includes(categoryFilter)) return false;
    return true;
  });

  return Promise.all(
    filtered.map(async (v) => {
      const serialized = await serializeVetProfile(v, false);
      const stats = reviewStats.get(v.id);
      return {
        ...serialized,
        averageRating: stats ? Number((stats.sum / stats.count).toFixed(1)) : null,
        reviewCount: stats?.count ?? 0,
        availabilityRulesCount: slotCounts.get(v.id) ?? 0,
      };
    }),
  );
}

export async function getPublicVerifiedVeterinarianDetail(profileId: string) {
  const rows = await db
    .select()
    .from(veterinarianProfiles)
    .where(
      and(
        eq(veterinarianProfiles.id, profileId),
        eq(veterinarianProfiles.verificationStatus, 'verified'),
      ),
    )
    .limit(1);

  const vet = rows[0];
  if (!vet) return null;

  const [availabilityRows, reviewRows, ownerUsers] = await Promise.all([
    db
      .select()
      .from(veterinarianAvailability)
      .where(
        and(
          eq(veterinarianAvailability.veterinarianProfileId, vet.id),
          eq(veterinarianAvailability.isAvailable, true),
        ),
      ),
    db
      .select()
      .from(veterinarianReviews)
      .where(eq(veterinarianReviews.veterinarianProfileId, vet.id))
      .orderBy(desc(veterinarianReviews.createdAt)),
    db.select().from(users),
  ]);

  const userByUid = new Map(ownerUsers.map((u) => [u.firebaseUid, u]));
  const totalRating = reviewRows.reduce((sum, r) => sum + r.rating, 0);

  return {
    veterinarian: {
      ...(await serializeVetProfile(vet, false)),
      averageRating:
        reviewRows.length > 0 ? Number((totalRating / reviewRows.length).toFixed(1)) : null,
      reviewCount: reviewRows.length,
    },
    availability: availabilityRows.map((a) => ({
      id: a.id,
      dayOfWeek: a.dayOfWeek,
      specificDate: a.specificDate,
      startTime: a.startTime,
      endTime: a.endTime,
      slotDurationMinutes: a.slotDurationMinutes,
      timezone: a.timezone,
      isAvailable: a.isAvailable,
    })),
    reviews: reviewRows.map((r) => ({
      id: r.id,
      appointmentId: r.appointmentId,
      rating: r.rating,
      reviewText: r.reviewText,
      vetResponse: r.vetResponse,
      vetRespondedAt: r.vetRespondedAt ? r.vetRespondedAt.toISOString() : null,
      ownerName: userByUid.get(r.ownerFirebaseUid)?.fullName ?? 'Pet Owner',
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

// ============================================================================
// AVAILABILITY MANAGEMENT & SLOT GENERATION
// ============================================================================

export async function listVetAvailability(veterinarianProfileId: string) {
  return db
    .select()
    .from(veterinarianAvailability)
    .where(eq(veterinarianAvailability.veterinarianProfileId, veterinarianProfileId));
}

async function assertNoAvailabilityOverlap(params: {
  veterinarianProfileId: string;
  dayOfWeek: number | null;
  specificDate: string | null;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  excludeId?: string;
}) {
  const existing = await db
    .select()
    .from(veterinarianAvailability)
    .where(eq(veterinarianAvailability.veterinarianProfileId, params.veterinarianProfileId));

  const reqStart = timeToMinutes(params.startTime);
  const reqEnd = timeToMinutes(params.endTime);

  for (const row of existing) {
    if (params.excludeId && row.id === params.excludeId) continue;
    if (row.isAvailable !== params.isAvailable) continue;

    const sameScope = params.specificDate
      ? row.specificDate === params.specificDate
      : row.specificDate === null && row.dayOfWeek === params.dayOfWeek;

    if (!sameScope) continue;

    const exStart = timeToMinutes(row.startTime);
    const exEnd = timeToMinutes(row.endTime);
    if (reqStart < exEnd && reqEnd > exStart) {
      throw new PortalConflictError(
        `This ${params.isAvailable ? 'availability window' : 'unavailable block'} overlaps an existing rule (${row.startTime.slice(0, 5)}–${row.endTime.slice(0, 5)}).`,
      );
    }
  }
}

export async function createVetAvailabilitySlot(
  decodedToken: DecodedIdToken,
  input: {
    dayOfWeek?: number | null;
    specificDate?: string | null;
    startTime: string;
    endTime: string;
    slotDurationMinutes: number;
    timezone: string;
    isAvailable?: boolean;
    blockReason?: string | null;
  },
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const start = normalizeHhMm(input.startTime);
  const end = normalizeHhMm(input.endTime);

  if (timeToMinutes(end) <= timeToMinutes(start)) {
    throw new PortalValidationError('End time must be after start time.');
  }
  if (input.dayOfWeek == null && !input.specificDate) {
    throw new PortalValidationError('Please select a day of week or specific date.');
  }

  const normalizedSpecificDate = input.specificDate || null;
  const normalizedDayOfWeek = normalizedSpecificDate ? null : input.dayOfWeek ?? null;
  const isAvailable = input.isAvailable ?? true;

  await assertNoAvailabilityOverlap({
    veterinarianProfileId: vetProfile.id,
    dayOfWeek: normalizedDayOfWeek,
    specificDate: normalizedSpecificDate,
    startTime: start,
    endTime: end,
    isAvailable,
  });

  const inserted = await db
    .insert(veterinarianAvailability)
    .values({
      veterinarianProfileId: vetProfile.id,
      vetFirebaseUid: vetProfile.firebaseUid,
      dayOfWeek: normalizedDayOfWeek,
      specificDate: normalizedSpecificDate,
      startTime: `${start}:00`,
      endTime: `${end}:00`,
      slotDurationMinutes: input.slotDurationMinutes,
      timezone: validateTimezone(input.timezone),
      isAvailable,
      blockReason: !isAvailable ? input.blockReason?.trim() || 'Unavailable / Clinic Leave' : null,
    })
    .returning();

  return inserted[0];
}

export async function updateVetAvailabilitySlot(
  decodedToken: DecodedIdToken,
  slotId: string,
  input: {
    dayOfWeek?: number | null;
    specificDate?: string | null;
    startTime?: string;
    endTime?: string;
    slotDurationMinutes?: number;
    timezone?: string;
    isAvailable?: boolean;
    blockReason?: string | null;
  },
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const existingRows = await db
    .select()
    .from(veterinarianAvailability)
    .where(
      and(
        eq(veterinarianAvailability.id, slotId),
        eq(veterinarianAvailability.veterinarianProfileId, vetProfile.id),
      ),
    )
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new PortalNotFoundError('Availability slot not found.');
  }

  const nextSpecificDate =
    input.specificDate !== undefined ? input.specificDate || null : existing.specificDate;
  const nextDayOfWeek = nextSpecificDate
    ? null
    : input.dayOfWeek !== undefined
      ? input.dayOfWeek
      : existing.dayOfWeek;
  const nextStart = input.startTime ? normalizeHhMm(input.startTime) : existing.startTime.slice(0, 5);
  const nextEnd = input.endTime ? normalizeHhMm(input.endTime) : existing.endTime.slice(0, 5);
  const nextIsAvailable = input.isAvailable !== undefined ? input.isAvailable : existing.isAvailable;

  if (timeToMinutes(nextEnd) <= timeToMinutes(nextStart)) {
    throw new PortalValidationError('End time must be after start time.');
  }
  if (nextDayOfWeek == null && !nextSpecificDate) {
    throw new PortalValidationError('Please select a day of week or specific date.');
  }

  await assertNoAvailabilityOverlap({
    veterinarianProfileId: vetProfile.id,
    dayOfWeek: nextDayOfWeek,
    specificDate: nextSpecificDate,
    startTime: nextStart,
    endTime: nextEnd,
    isAvailable: nextIsAvailable,
    excludeId: existing.id,
  });

  const updated = await db
    .update(veterinarianAvailability)
    .set({
      dayOfWeek: nextDayOfWeek,
      specificDate: nextSpecificDate,
      startTime: `${nextStart}:00`,
      endTime: `${nextEnd}:00`,
      slotDurationMinutes: input.slotDurationMinutes ?? existing.slotDurationMinutes,
      timezone: input.timezone ? validateTimezone(input.timezone) : existing.timezone,
      isAvailable: nextIsAvailable,
      blockReason: nextIsAvailable
        ? null
        : input.blockReason !== undefined
          ? input.blockReason?.trim() || 'Unavailable / Clinic Leave'
          : existing.blockReason || 'Unavailable / Clinic Leave',
      updatedAt: new Date(),
    })
    .where(eq(veterinarianAvailability.id, existing.id))
    .returning();

  return updated[0];
}

export async function deleteVetAvailabilitySlot(
  decodedToken: DecodedIdToken,
  slotId: string,
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const deleted = await db
    .delete(veterinarianAvailability)
    .where(
      and(
        eq(veterinarianAvailability.id, slotId),
        eq(veterinarianAvailability.veterinarianProfileId, vetProfile.id),
      ),
    )
    .returning();
  return deleted.length > 0;
}

export async function getAvailableTimeSlotsForDate(
  veterinarianProfileId: string,
  dateIso: string,
) {
  const vetRows = await db
    .select()
    .from(veterinarianProfiles)
    .where(
      and(
        eq(veterinarianProfiles.id, veterinarianProfileId),
        eq(veterinarianProfiles.verificationStatus, 'verified'),
      ),
    )
    .limit(1);
  if (!vetRows[0]) {
    throw new PortalNotFoundError('Verified veterinarian not found.');
  }

  const d = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    throw new PortalValidationError('Invalid appointment date.');
  }
  const dow = d.getUTCDay();

  const [rules, existingAppts] = await Promise.all([
    db
      .select()
      .from(veterinarianAvailability)
      .where(eq(veterinarianAvailability.veterinarianProfileId, veterinarianProfileId)),
    db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.veterinarianProfileId, veterinarianProfileId),
          eq(appointments.appointmentDate, dateIso),
        ),
      ),
  ]);

  const openRulesAll = rules.filter((r) => r.isAvailable);
  const blockedRulesForDate = rules.filter(
    (r) =>
      !r.isAvailable &&
      (r.specificDate === dateIso || (r.specificDate === null && r.dayOfWeek === dow)),
  );

  const dateSpecificOpen = openRulesAll.filter((r) => r.specificDate === dateIso);
  const applicableRules =
    dateSpecificOpen.length > 0
      ? dateSpecificOpen
      : openRulesAll.filter((r) => r.specificDate === null && r.dayOfWeek === dow);

  const blockingAppts = existingAppts.filter(
    (a) => a.status !== 'cancelled' && a.status !== 'rejected',
  );

  const slots: Array<{ startTime: string; endTime: string; timezone: string }> = [];
  const seen = new Set<string>();

  for (const rule of applicableRules) {
    const startMins = timeToMinutes(rule.startTime);
    const endMins = timeToMinutes(rule.endTime);
    const step = rule.slotDurationMinutes || 30;
    for (let t = startMins; t + step <= endMins; t += step) {
      const s = minutesToHhMm(t);
      const e = minutesToHhMm(t + step);
      const overlapsBlockedWindow = blockedRulesForDate.some((b) => {
        const bs = timeToMinutes(b.startTime);
        const be = timeToMinutes(b.endTime);
        return t < be && t + step > bs;
      });
      if (overlapsBlockedWindow) continue;

      const overlaps = blockingAppts.some((a) => {
        if (!a.startTime || !a.endTime) return false;
        const as = timeToMinutes(a.startTime);
        const ae = timeToMinutes(a.endTime);
        return t < ae && t + step > as;
      });
      if (!overlaps && !seen.has(`${s}-${e}`)) {
        seen.add(`${s}-${e}`);
        slots.push({ startTime: s, endTime: e, timezone: rule.timezone });
      }
    }
  }

  slots.sort((a, b) => a.startTime.localeCompare(b.startTime));
  const primaryBlockReason =
    blockedRulesForDate.find((b) => Boolean(b.blockReason))?.blockReason ??
    (blockedRulesForDate.length > 0 ? 'Clinic leave / unavailable date' : null);

  return {
    date: dateIso,
    slots,
    hasConfiguredAvailability: openRulesAll.length > 0,
    isBlockedDate: blockedRulesForDate.length > 0 && slots.length === 0,
    blockReason: primaryBlockReason,
  };
}

// ============================================================================
// OWNER PET SYNC & PATIENT CONSENT ACCESS CONTROL
// ============================================================================

export async function syncOwnerPetsForPortal(
  decodedToken: DecodedIdToken,
  petsInput: Array<{
    id: string;
    name: string;
    category: string;
    species: string;
    breed?: string | null;
    gender?: string | null;
    dateOfBirth?: string | null;
    approximateAge?: string | null;
    color?: string | null;
    weight?: string | null;
    microchipId?: string | null;
    foodPreferences?: string | null;
    dietaryRestrictions?: string | null;
    allergies?: string | null;
    specialCareRequirements?: string | null;
    activityLevel?: string | null;
    description?: string | null;
    sterilizationStatus?: string | null;
    emergencyContact?: string | null;
    petStatus?: string;
    primaryPhotoUrl?: string | null;
  }>,
) {
  const user = await ensureOwnerUserForPortal(decodedToken);
  let syncedCount = 0;

  for (const pet of petsInput) {
    const existingRows = await db.select().from(pets).where(eq(pets.id, pet.id)).limit(1);
    const existing = existingRows[0];
    if (existing && existing.ownerFirebaseUid !== user.firebaseUid) {
      throw new PortalAuthorizationError('Cannot sync a pet belonging to another account.');
    }

    if (!existing) {
      await db.insert(pets).values({
        id: pet.id,
        ownerId: user.id,
        ownerFirebaseUid: user.firebaseUid,
        name: pet.name,
        category: pet.category,
        species: pet.species,
        breed: pet.breed ?? null,
        gender: pet.gender ?? null,
        dateOfBirth: pet.dateOfBirth ?? null,
        approximateAge: pet.approximateAge ?? null,
        color: pet.color ?? null,
        weight: pet.weight ?? null,
        microchipId: pet.microchipId ?? null,
        foodPreferences: pet.foodPreferences ?? null,
        dietaryRestrictions: pet.dietaryRestrictions ?? null,
        allergies: pet.allergies ?? null,
        specialCareRequirements: pet.specialCareRequirements ?? null,
        activityLevel: pet.activityLevel ?? null,
        description: pet.description ?? null,
        sterilizationStatus: pet.sterilizationStatus ?? null,
        emergencyContact: pet.emergencyContact ?? null,
        petStatus: pet.petStatus ?? 'Active',
        photoUrl: pet.primaryPhotoUrl ?? null,
      });
    } else {
      await db
        .update(pets)
        .set({
          name: pet.name,
          category: pet.category,
          species: pet.species,
          breed: pet.breed ?? null,
          gender: pet.gender ?? null,
          dateOfBirth: pet.dateOfBirth ?? null,
          approximateAge: pet.approximateAge ?? null,
          color: pet.color ?? null,
          weight: pet.weight ?? null,
          microchipId: pet.microchipId ?? null,
          foodPreferences: pet.foodPreferences ?? null,
          dietaryRestrictions: pet.dietaryRestrictions ?? null,
          allergies: pet.allergies ?? null,
          specialCareRequirements: pet.specialCareRequirements ?? null,
          activityLevel: pet.activityLevel ?? null,
          description: pet.description ?? null,
          sterilizationStatus: pet.sterilizationStatus ?? null,
          emergencyContact: pet.emergencyContact ?? null,
          petStatus: pet.petStatus ?? existing.petStatus,
          ...(pet.primaryPhotoUrl ? { photoUrl: pet.primaryPhotoUrl } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(pets.id, pet.id), eq(pets.ownerFirebaseUid, user.firebaseUid)));
    }
    syncedCount += 1;
  }

  return { syncedPets: syncedCount };
}

export async function grantOrUpdatePatientAccess(params: {
  ownerFirebaseUid: string;
  petId: string;
  veterinarianProfileId: string;
  accessScope: 'full_history' | 'appointment_limited';
  grantedVia: 'owner_explicit' | 'appointment';
  appointmentId?: string | null;
}) {
  const [petRows, vetRows] = await Promise.all([
    db
      .select()
      .from(pets)
      .where(and(eq(pets.id, params.petId), eq(pets.ownerFirebaseUid, params.ownerFirebaseUid)))
      .limit(1),
    db
      .select()
      .from(veterinarianProfiles)
      .where(
        and(
          eq(veterinarianProfiles.id, params.veterinarianProfileId),
          eq(veterinarianProfiles.verificationStatus, 'verified'),
        ),
      )
      .limit(1),
  ]);

  if (!petRows[0]) {
    throw new PortalNotFoundError('Pet not found in your account.');
  }
  if (!vetRows[0]) {
    throw new PortalNotFoundError('Verified veterinarian profile not found.');
  }

  const existing = await db
    .select()
    .from(veterinarianPatientAccess)
    .where(
      and(
        eq(veterinarianPatientAccess.petId, params.petId),
        eq(veterinarianPatientAccess.veterinarianProfileId, params.veterinarianProfileId),
      ),
    )
    .limit(1);

  let record;
  if (existing[0]) {
    const updated = await db
      .update(veterinarianPatientAccess)
      .set({
        accessScope: params.accessScope,
        grantedVia: params.grantedVia,
        ...(params.appointmentId ? { appointmentId: params.appointmentId } : {}),
        isActive: true,
        grantedAt: new Date(),
        revokedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(veterinarianPatientAccess.id, existing[0].id))
      .returning();
    record = updated[0];
  } else {
    const inserted = await db
      .insert(veterinarianPatientAccess)
      .values({
        petId: params.petId,
        ownerFirebaseUid: params.ownerFirebaseUid,
        veterinarianProfileId: params.veterinarianProfileId,
        vetFirebaseUid: vetRows[0].firebaseUid,
        accessScope: params.accessScope,
        grantedVia: params.grantedVia,
        appointmentId: params.appointmentId ?? null,
        isActive: true,
      })
      .returning();
    record = inserted[0];
  }

  await appendMedicalAuditLog({
    actorFirebaseUid: params.ownerFirebaseUid,
    actorRole: 'pet_owner',
    entityType: 'veterinarian_patient_access',
    entityId: record.id,
    petId: params.petId,
    action: 'access_granted',
    summary: `Owner granted ${params.accessScope} access to Dr. ${vetRows[0].fullName}`,
  });

  return record;
}

export async function revokePatientAccess(
  ownerFirebaseUid: string,
  petId: string,
  veterinarianProfileId: string,
) {
  const existing = await db
    .select()
    .from(veterinarianPatientAccess)
    .where(
      and(
        eq(veterinarianPatientAccess.petId, petId),
        eq(veterinarianPatientAccess.veterinarianProfileId, veterinarianProfileId),
        eq(veterinarianPatientAccess.ownerFirebaseUid, ownerFirebaseUid),
      ),
    )
    .limit(1);

  if (!existing[0]) {
    return null;
  }

  const updated = await db
    .update(veterinarianPatientAccess)
    .set({
      isActive: false,
      revokedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(veterinarianPatientAccess.id, existing[0].id))
    .returning();

  await appendMedicalAuditLog({
    actorFirebaseUid: ownerFirebaseUid,
    actorRole: 'pet_owner',
    entityType: 'veterinarian_patient_access',
    entityId: existing[0].id,
    petId,
    action: 'access_revoked',
    summary: 'Pet owner revoked veterinarian access to patient records.',
  });

  return updated[0];
}

export async function listOwnerPatientAccessGrants(ownerFirebaseUid: string) {
  const [grants, ownerPets, allVets] = await Promise.all([
    db
      .select()
      .from(veterinarianPatientAccess)
      .where(eq(veterinarianPatientAccess.ownerFirebaseUid, ownerFirebaseUid))
      .orderBy(desc(veterinarianPatientAccess.updatedAt)),
    db.select().from(pets).where(eq(pets.ownerFirebaseUid, ownerFirebaseUid)),
    db.select().from(veterinarianProfiles),
  ]);

  const petMap = new Map(ownerPets.map((p) => [p.id, p]));
  const vetMap = new Map(allVets.map((v) => [v.id, v]));

  return grants.map((g) => {
    const p = petMap.get(g.petId);
    const v = vetMap.get(g.veterinarianProfileId);
    return {
      id: g.id,
      petId: g.petId,
      petName: p?.name ?? 'Pet',
      petSpecies: p?.species ?? '',
      veterinarianProfileId: g.veterinarianProfileId,
      vetName: v?.fullName ?? 'Veterinarian',
      clinicName: v?.clinicName ?? null,
      specialization: v?.specialization ?? null,
      accessScope: g.accessScope,
      grantedVia: g.grantedVia,
      isActive: g.isActive,
      grantedAt: g.grantedAt.toISOString(),
      revokedAt: g.revokedAt ? g.revokedAt.toISOString() : null,
    };
  });
}

/**
 * Strictly checks whether a verified veterinarian currently has active authorization
 * to access a specific pet's clinical chart:
 * - An explicit grant exists with `isActive === true`
 * - OR no explicit revocation (`isActive === false`) exists AND there is an active
 *   confirmed/rescheduled/completed/pending appointment granting limited scope.
 * Once an owner revokes `veterinarian_patient_access`, future vet access is IMMEDIATELY blocked.
 */
export async function verifyVetCanAccessPet(
  veterinarianProfileId: string,
  petId: string,
): Promise<{
  pet: typeof pets.$inferSelect;
  ownerUser: typeof users.$inferSelect | null;
  accessScope: 'full_history' | 'appointment_limited';
}> {
  const [petRows, accessRows, apptRows] = await Promise.all([
    db.select().from(pets).where(eq(pets.id, petId)).limit(1),
    db
      .select()
      .from(veterinarianPatientAccess)
      .where(
        and(
          eq(veterinarianPatientAccess.petId, petId),
          eq(veterinarianPatientAccess.veterinarianProfileId, veterinarianProfileId),
        ),
      )
      .limit(1),
    db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.petId, petId),
          eq(appointments.veterinarianProfileId, veterinarianProfileId),
        ),
      ),
  ]);

  const pet = petRows[0];
  if (!pet) {
    throw new PortalNotFoundError('Patient pet profile not found.');
  }

  const explicit = accessRows[0];
  if (explicit) {
    if (!explicit.isActive) {
      throw new PortalAuthorizationError(
        'Access to this pet’s medical records has been revoked by the pet owner.',
      );
    }
    const ownerRows = await db
      .select()
      .from(users)
      .where(eq(users.firebaseUid, pet.ownerFirebaseUid))
      .limit(1);

    return {
      pet,
      ownerUser: ownerRows[0] ?? null,
      accessScope: explicit.accessScope as 'full_history' | 'appointment_limited',
    };
  }

  const activeAppt = apptRows.find((a) =>
    a.status === 'confirmed' || a.status === 'rescheduled' || a.status === 'completed',
  );
  if (!activeAppt) {
    throw new PortalAuthorizationError(
      'Owner authorization or an active confirmed appointment is required to view this pet’s records.',
    );
  }

  const ownerRows = await db
    .select()
    .from(users)
    .where(eq(users.firebaseUid, pet.ownerFirebaseUid))
    .limit(1);

  return {
    pet,
    ownerUser: ownerRows[0] ?? null,
    accessScope: 'appointment_limited',
  };
}

// ============================================================================
// APPOINTMENTS & CONFLICT PREVENTION
// ============================================================================

async function assertNoAppointmentConflict(
  params: {
    veterinarianProfileId: string;
    appointmentDate: string;
    startTime: string;
    endTime: string;
    excludeAppointmentId?: string;
  },
  dbClient: typeof db = db,
) {
  const d = new Date(`${params.appointmentDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    throw new PortalValidationError('Invalid appointment date.');
  }
  const dow = d.getUTCDay();

  const [existing, availabilityRules] = await Promise.all([
    dbClient
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.veterinarianProfileId, params.veterinarianProfileId),
          eq(appointments.appointmentDate, params.appointmentDate),
        ),
      ),
    dbClient
      .select()
      .from(veterinarianAvailability)
      .where(eq(veterinarianAvailability.veterinarianProfileId, params.veterinarianProfileId)),
  ]);

  const reqStart = timeToMinutes(params.startTime);
  const reqEnd = timeToMinutes(params.endTime);

  const blockedWindow = availabilityRules.find((r) => {
    if (r.isAvailable) return false;
    const matchesDate =
      r.specificDate === params.appointmentDate || (r.specificDate === null && r.dayOfWeek === dow);
    if (!matchesDate) return false;
    const bs = timeToMinutes(r.startTime);
    const be = timeToMinutes(r.endTime);
    return reqStart < be && reqEnd > bs;
  });

  if (blockedWindow) {
    throw new PortalConflictError(
      `Time slot ${normalizeHhMm(params.startTime)}–${normalizeHhMm(params.endTime)} on ${params.appointmentDate} falls within an unavailable clinic block${
        blockedWindow.blockReason ? ` (${blockedWindow.blockReason})` : ''
      }.`,
    );
  }

  for (const a of existing) {
    if (params.excludeAppointmentId && a.id === params.excludeAppointmentId) continue;
    if (a.status === 'cancelled' || a.status === 'rejected') continue;
    if (!a.startTime || !a.endTime) continue;

    const exStart = timeToMinutes(a.startTime);
    const exEnd = timeToMinutes(a.endTime);
    if (reqStart < exEnd && reqEnd > exStart) {
      throw new PortalConflictError(
        `Time slot ${normalizeHhMm(params.startTime)}–${normalizeHhMm(params.endTime)} on ${params.appointmentDate} conflicts with an existing appointment.`,
      );
    }
  }
}

export async function requestAppointment(
  decodedToken: DecodedIdToken,
  input: {
    petId: string;
    veterinarianProfileId: string;
    appointmentDate: string;
    startTime: string;
    endTime?: string;
    timezone: string;
    reason: string;
    ownerNotes?: string | null;
    shareFullHistory?: boolean;
  },
) {
  const owner = await ensureOwnerUserForPortal(decodedToken);

  const [petRows, vetRows] = await Promise.all([
    db
      .select()
      .from(pets)
      .where(and(eq(pets.id, input.petId), eq(pets.ownerFirebaseUid, owner.firebaseUid)))
      .limit(1),
    db
      .select()
      .from(veterinarianProfiles)
      .where(
        and(
          eq(veterinarianProfiles.id, input.veterinarianProfileId),
          eq(veterinarianProfiles.verificationStatus, 'verified'),
        ),
      )
      .limit(1),
  ]);

  const pet = petRows[0];
  const vet = vetRows[0];
  if (!pet) {
    throw new PortalNotFoundError('Selected pet was not found in your account.');
  }
  if (!vet) {
    throw new PortalNotFoundError('Selected veterinarian is not verified or could not be found.');
  }

  const startHhMm = normalizeHhMm(input.startTime);
  const startMins = timeToMinutes(startHhMm);
  const endHhMm = input.endTime ? normalizeHhMm(input.endTime) : minutesToHhMm(startMins + 30);
  if (timeToMinutes(endHhMm) <= startMins) {
    throw new PortalValidationError('Appointment end time must be after start time.');
  }

  const tz = validateTimezone(input.timezone);
  const scheduledAt = new Date(`${input.appointmentDate}T${startHhMm}:00Z`);

  const appt = await withVetDateLock(vet.id, input.appointmentDate, async (tx) => {
    await assertNoAppointmentConflict(
      {
        veterinarianProfileId: vet.id,
        appointmentDate: input.appointmentDate,
        startTime: startHhMm,
        endTime: endHhMm,
      },
      tx,
    );

    const inserted = await tx
      .insert(appointments)
      .values({
        petId: pet.id,
        ownerId: owner.id,
        veterinarianId: vet.veterinarianId ?? null,
        veterinarianProfileId: vet.id,
        ownerFirebaseUid: owner.firebaseUid,
        vetFirebaseUid: vet.firebaseUid,
        appointmentDate: input.appointmentDate,
        startTime: `${startHhMm}:00`,
        endTime: `${endHhMm}:00`,
        scheduledAt,
        timezone: tz,
        reason: input.reason.trim(),
        ownerNotes: input.ownerNotes?.trim() || null,
        status: 'pending',
      })
      .returning();

    return inserted[0];
  });

  await grantOrUpdatePatientAccess({
    ownerFirebaseUid: owner.firebaseUid,
    petId: pet.id,
    veterinarianProfileId: vet.id,
    accessScope: input.shareFullHistory ? 'full_history' : 'appointment_limited',
    grantedVia: input.shareFullHistory ? 'owner_explicit' : 'appointment',
    appointmentId: appt.id,
  });

  await createPortalNotification({
    userId: vet.userId,
    title: `New Appointment Request: ${pet.name}`,
    message: `${owner.fullName} requested an appointment for ${pet.name} (${pet.species}) on ${input.appointmentDate} at ${startHhMm}.`,
    category: 'appointment_request',
    actionUrl: '/dashboard/vet',
  });

  return hydrateAppointments([appt]);
}

async function hydrateAppointments(rows: Array<typeof appointments.$inferSelect>) {
  if (rows.length === 0) return [];
  const [allPets, allVets, allUsers, allReviews] = await Promise.all([
    db.select().from(pets),
    db.select().from(veterinarianProfiles),
    db.select().from(users),
    db.select().from(veterinarianReviews),
  ]);

  const petMap = new Map(allPets.map((p) => [p.id, p]));
  const vetMap = new Map(allVets.map((v) => [v.id, v]));
  const userMap = new Map(allUsers.map((u) => [u.firebaseUid, u]));
  const reviewMap = new Map(allReviews.map((r) => [r.appointmentId, r]));

  const primaryPhotoRows = await db
    .select()
    .from(petPhotos)
    .where(eq(petPhotos.isPrimary, true));
  const photoMap = new Map<string, string>();
  await Promise.all(
    primaryPhotoRows.map(async (ph) => {
      if (!photoMap.has(ph.petId)) {
        photoMap.set(ph.petId, await createSignedMediaUrl(ph.storagePath));
      }
    }),
  );

  return Promise.all(
    rows.map(async (a) => {
      const pet = petMap.get(a.petId);
      const vet = a.veterinarianProfileId ? vetMap.get(a.veterinarianProfileId) : undefined;
      const owner = a.ownerFirebaseUid ? userMap.get(a.ownerFirebaseUid) : undefined;
      const review = reviewMap.get(a.id);
      return {
        id: a.id,
        petId: a.petId,
        petName: pet?.name ?? 'Pet',
        petCategory: pet?.category ?? 'Dogs',
        petSpecies: pet?.species ?? '',
        petBreed: pet?.breed ?? null,
        petPhotoUrl: photoMap.get(a.petId) ?? pet?.photoUrl ?? null,
        ownerFirebaseUid: a.ownerFirebaseUid ?? '',
        ownerName: owner?.fullName ?? 'Pet Owner',
        ownerEmail: owner?.email ?? '',
        ownerPhone: owner?.phone ?? null,
        veterinarianProfileId: a.veterinarianProfileId ?? '',
        vetName: vet?.fullName ?? 'Veterinarian',
        vetClinicName: vet?.clinicName ?? null,
        vetCity: vet?.city ?? null,
        vetSpecialization: vet?.specialization ?? null,
        vetPhotoUrl: vet?.profilePhotoPath
          ? await createSignedMediaUrl(vet.profilePhotoPath)
          : null,
        appointmentDate:
          a.appointmentDate ?? a.scheduledAt.toISOString().slice(0, 10),
        startTime: a.startTime ? a.startTime.slice(0, 5) : '09:00',
        endTime: a.endTime ? a.endTime.slice(0, 5) : '09:30',
        timezone: a.timezone,
        reason: a.reason,
        status: a.status as
          | 'pending'
          | 'confirmed'
          | 'rescheduled'
          | 'completed'
          | 'cancelled'
          | 'rejected',
        ownerNotes: a.ownerNotes,
        vetNotes: a.vetNotes,
        rejectionReason: a.rejectionReason,
        cancellationReason: a.cancellationReason,
        rescheduleReason: a.rescheduleReason ?? null,
        followUpRecommendedDate: a.followUpRecommendedDate,
        hasReview: Boolean(review),
        reviewRating: review?.rating ?? null,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      };
    }),
  );
}

export async function listOwnerAppointments(decodedToken: DecodedIdToken) {
  const owner = await ensureOwnerUserForPortal(decodedToken);
  const rows = await db
    .select()
    .from(appointments)
    .where(eq(appointments.ownerFirebaseUid, owner.firebaseUid))
    .orderBy(desc(appointments.scheduledAt));
  return hydrateAppointments(rows);
}

export async function listVetAppointments(
  decodedToken: DecodedIdToken,
  statusFilter?: string,
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const rows = await db
    .select()
    .from(appointments)
    .where(eq(appointments.veterinarianProfileId, vetProfile.id))
    .orderBy(desc(appointments.scheduledAt));

  const filtered =
    statusFilter && statusFilter !== 'all'
      ? rows.filter((r) => r.status === statusFilter)
      : rows;
  return hydrateAppointments(filtered);
}

export async function vetUpdateAppointment(
  decodedToken: DecodedIdToken,
  appointmentId: string,
  input: {
    action: 'confirm' | 'reject' | 'reschedule' | 'complete' | 'cancel';
    rejectionReason?: string | null;
    cancellationReason?: string | null;
    rescheduleReason?: string | null;
    vetNotes?: string | null;
    appointmentDate?: string;
    startTime?: string;
    endTime?: string;
    followUpRecommendedDate?: string | null;
  },
) {
  const { vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const initialRows = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.id, appointmentId),
        eq(appointments.veterinarianProfileId, vetProfile.id),
      ),
    )
    .limit(1);

  const initialAppt = initialRows[0];
  if (!initialAppt) {
    throw new PortalNotFoundError('Appointment not found.');
  }

  const lockDate =
    input.action === 'reschedule' && input.appointmentDate
      ? input.appointmentDate
      : initialAppt.appointmentDate ?? initialAppt.scheduledAt.toISOString().slice(0, 10);

  const { updatedRows, nextStatus, nextDate, nextStart, apptOwnerId, apptPetId } =
    await withVetDateLock(vetProfile.id, lockDate, async (tx) => {
      const freshRows = await tx
        .select()
        .from(appointments)
        .where(
          and(
            eq(appointments.id, appointmentId),
            eq(appointments.veterinarianProfileId, vetProfile.id),
          ),
        )
        .limit(1);

      const appt = freshRows[0];
      if (!appt) {
        throw new PortalNotFoundError('Appointment not found.');
      }

      let computedStatus = appt.status;
      let computedDate = appt.appointmentDate ?? appt.scheduledAt.toISOString().slice(0, 10);
      let computedStart = appt.startTime ? appt.startTime.slice(0, 5) : '09:00';
      let computedEnd = appt.endTime ? appt.endTime.slice(0, 5) : '09:30';

      if (input.action === 'confirm') {
        if (appt.status === 'cancelled' || appt.status === 'rejected' || appt.status === 'completed') {
          throw new PortalValidationError(
            `Cannot confirm an appointment that is already ${appt.status}.`,
          );
        }
        await assertNoAppointmentConflict(
          {
            veterinarianProfileId: vetProfile.id,
            appointmentDate: computedDate,
            startTime: computedStart,
            endTime: computedEnd,
            excludeAppointmentId: appt.id,
          },
          tx,
        );
        computedStatus = 'confirmed';
      } else if (input.action === 'reject') {
        if (appt.status === 'completed' || appt.status === 'cancelled') {
          throw new PortalValidationError(
            `Cannot decline an appointment that is already ${appt.status}.`,
          );
        }
        if (!input.rejectionReason?.trim()) {
          throw new PortalValidationError('Please provide a reason for declining the appointment.');
        }
        computedStatus = 'rejected';
      } else if (input.action === 'reschedule') {
        if (appt.status === 'cancelled' || appt.status === 'rejected' || appt.status === 'completed') {
          throw new PortalValidationError(
            `Cannot reschedule an appointment that is already ${appt.status}.`,
          );
        }
        if (!input.appointmentDate || !input.startTime) {
          throw new PortalValidationError('Please provide the new date and start time.');
        }
        computedDate = input.appointmentDate;
        computedStart = normalizeHhMm(input.startTime);
        computedEnd = input.endTime
          ? normalizeHhMm(input.endTime)
          : minutesToHhMm(timeToMinutes(computedStart) + 30);
        if (timeToMinutes(computedEnd) <= timeToMinutes(computedStart)) {
          throw new PortalValidationError('End time must be after start time.');
        }
        await assertNoAppointmentConflict(
          {
            veterinarianProfileId: vetProfile.id,
            appointmentDate: computedDate,
            startTime: computedStart,
            endTime: computedEnd,
            excludeAppointmentId: appt.id,
          },
          tx,
        );
        computedStatus = 'rescheduled';
      } else if (input.action === 'complete') {
        if (appt.status === 'cancelled' || appt.status === 'rejected') {
          throw new PortalValidationError(
            `Cannot mark a ${appt.status} appointment as completed.`,
          );
        }
        computedStatus = 'completed';
      } else if (input.action === 'cancel') {
        if (appt.status === 'completed') {
          throw new PortalValidationError('Completed appointments cannot be cancelled.');
        }
        computedStatus = 'cancelled';
      }

      const updated = await tx
        .update(appointments)
        .set({
          status: computedStatus,
          appointmentDate: computedDate,
          startTime: `${computedStart}:00`,
          endTime: `${computedEnd}:00`,
          scheduledAt: new Date(`${computedDate}T${computedStart}:00Z`),
          ...(input.vetNotes !== undefined ? { vetNotes: input.vetNotes?.trim() || null } : {}),
          ...(input.rejectionReason !== undefined
            ? { rejectionReason: input.rejectionReason?.trim() || null }
            : {}),
          ...(input.cancellationReason !== undefined
            ? { cancellationReason: input.cancellationReason?.trim() || null }
            : {}),
          ...(input.rescheduleReason !== undefined
            ? { rescheduleReason: input.rescheduleReason?.trim() || null }
            : {}),
          ...(input.followUpRecommendedDate !== undefined
            ? { followUpRecommendedDate: input.followUpRecommendedDate || null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(appointments.id, appt.id))
        .returning();

      return {
        updatedRows: updated,
        nextStatus: computedStatus,
        nextDate: computedDate,
        nextStart: computedStart,
        apptOwnerId: appt.ownerId,
        apptPetId: appt.petId,
      };
    });

  const petRows = await db.select().from(pets).where(eq(pets.id, apptPetId)).limit(1);
  const petName = petRows[0]?.name ?? 'your pet';

  const statusTitleMap: Record<string, string> = {
    confirmed: `Appointment Confirmed for ${petName}`,
    rejected: `Appointment Declined for ${petName}`,
    rescheduled: `Appointment Rescheduled for ${petName}`,
    completed: `Consultation Completed for ${petName}`,
    cancelled: `Appointment Cancelled for ${petName}`,
  };

  await createPortalNotification({
    userId: apptOwnerId,
    title: statusTitleMap[nextStatus] ?? `Appointment Update for ${petName}`,
    message:
      nextStatus === 'rescheduled'
        ? `Dr. ${vetProfile.fullName} proposed ${nextDate} at ${nextStart}${
            input.rescheduleReason?.trim() ? ` (${input.rescheduleReason.trim()})` : ''
          }.`
        : nextStatus === 'rejected'
          ? `Dr. ${vetProfile.fullName} could not accept the request: ${input.rejectionReason?.trim()}`
          : `Dr. ${vetProfile.fullName} marked your appointment on ${nextDate} as ${nextStatus}.`,
    category: `appointment_${nextStatus}`,
    actionUrl: '/dashboard/owner/appointments',
  });

  const hydrated = await hydrateAppointments(updatedRows);
  return hydrated[0];
}

export async function ownerCancelAppointment(
  decodedToken: DecodedIdToken,
  appointmentId: string,
  reason?: string | null,
) {
  const owner = await ensureOwnerUserForPortal(decodedToken);
  const rows = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.id, appointmentId),
        eq(appointments.ownerFirebaseUid, owner.firebaseUid),
      ),
    )
    .limit(1);

  const appt = rows[0];
  if (!appt) {
    throw new PortalNotFoundError('Appointment not found.');
  }
  if (appt.status === 'completed') {
    throw new PortalValidationError('Completed appointments cannot be cancelled.');
  }
  if (appt.status === 'cancelled' || appt.status === 'rejected') {
    throw new PortalValidationError(`Appointment is already ${appt.status}.`);
  }

  const updated = await db
    .update(appointments)
    .set({
      status: 'cancelled',
      cancellationReason: reason?.trim() || 'Cancelled by pet owner',
      updatedAt: new Date(),
    })
    .where(eq(appointments.id, appt.id))
    .returning();

  if (appt.veterinarianProfileId) {
    const vetRows = await db
      .select()
      .from(veterinarianProfiles)
      .where(eq(veterinarianProfiles.id, appt.veterinarianProfileId))
      .limit(1);
    if (vetRows[0]) {
      await createPortalNotification({
        userId: vetRows[0].userId,
        title: 'Appointment Cancelled by Pet Owner',
        message: `${owner.fullName} cancelled the appointment scheduled for ${appt.appointmentDate ?? 'upcoming date'}.`,
        category: 'appointment_cancelled',
        actionUrl: '/dashboard/vet',
      });
    }
  }

  const hydrated = await hydrateAppointments(updated);
  return hydrated[0];
}

// ============================================================================
// VETERINARIAN DASHBOARD OVERVIEW
// ============================================================================

export async function getVetDashboardOverview(decodedToken: DecodedIdToken) {
  const { user, vetProfile } = await requireVerifiedVetProfile(decodedToken);
  const profileSerialized = await serializeVetProfile(vetProfile, true, user.accountStatus);

  const [accessRows, apptRows, consultationRows, notifRows, availabilityRows] =
    await Promise.all([
      db
        .select()
        .from(veterinarianPatientAccess)
        .where(
          and(
            eq(veterinarianPatientAccess.veterinarianProfileId, vetProfile.id),
            eq(veterinarianPatientAccess.isActive, true),
          ),
        ),
      db
        .select()
        .from(appointments)
        .where(eq(appointments.veterinarianProfileId, vetProfile.id))
        .orderBy(desc(appointments.scheduledAt)),
      db
        .select()
        .from(consultations)
        .where(eq(consultations.veterinarianProfileId, vetProfile.id))
        .orderBy(desc(consultations.consultationDate)),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(12),
      db
        .select()
        .from(veterinarianAvailability)
        .where(
          and(
            eq(veterinarianAvailability.veterinarianProfileId, vetProfile.id),
            eq(veterinarianAvailability.isAvailable, true),
          ),
        ),
    ]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const patientIds = new Set<string>();
  for (const a of accessRows) patientIds.add(a.petId);

  const revokedPetIds = new Set(
    (
      await db
        .select()
        .from(veterinarianPatientAccess)
        .where(
          and(
            eq(veterinarianPatientAccess.veterinarianProfileId, vetProfile.id),
            eq(veterinarianPatientAccess.isActive, false),
          ),
        )
    ).map((r) => r.petId),
  );
  for (const ap of apptRows) {
    if (
      !revokedPetIds.has(ap.petId) &&
      (ap.status === 'confirmed' || ap.status === 'rescheduled' || ap.status === 'completed')
    ) {
      patientIds.add(ap.petId);
    }
  }

  const pendingRequests = apptRows.filter((a) => a.status === 'pending');
  const todaysAppointments = apptRows
    .filter(
      (a) =>
        (a.appointmentDate ?? a.scheduledAt.toISOString().slice(0, 10)) === todayIso &&
        a.status !== 'cancelled' &&
        a.status !== 'rejected',
    )
    .sort((a, b) => (a.startTime ?? '09:00').localeCompare(b.startTime ?? '09:00'));

  const upcomingAppointments = apptRows.filter(
    (a) =>
      (a.status === 'confirmed' || a.status === 'rescheduled') &&
      (a.appointmentDate ?? todayIso) >= todayIso,
  );
  const completedConsultationsCount = consultationRows.length;
  const followUpConsultations = consultationRows.filter(
    (c) => Boolean(c.followUpDate) && (c.followUpDate ?? '') >= todayIso,
  );

  const [hydratedToday, hydratedUpcoming, hydratedPending] = await Promise.all([
    hydrateAppointments(todaysAppointments.slice(0, 10)),
    hydrateAppointments(upcomingAppointments.slice(0, 6)),
    hydrateAppointments(pendingRequests.slice(0, 6)),
  ]);

  const allPets = await db.select().from(pets);
  const petMap = new Map(allPets.map((p) => [p.id, p]));

  const recentConsultations = consultationRows.slice(0, 5).map((c) => {
    const p = petMap.get(c.petId);
    return {
      id: c.id,
      petId: c.petId,
      petName: p?.name ?? 'Patient',
      petSpecies: p?.species ?? '',
      consultationDate: c.consultationDate,
      diagnosis: c.diagnosis,
      followUpDate: c.followUpDate,
    };
  });

  const recentActivity = [
    ...apptRows.slice(0, 5).map((a) => ({
      id: `appt-${a.id}`,
      type: 'appointment' as const,
      title: `${petMap.get(a.petId)?.name ?? 'Patient'} — ${a.status === 'pending' ? 'requested' : a.status}`,
      subtitle: `${a.appointmentDate ?? a.scheduledAt.toISOString().slice(0, 10)} · ${a.reason}`,
      timestamp: a.updatedAt.toISOString(),
    })),
    ...consultationRows.slice(0, 5).map((c) => ({
      id: `cons-${c.id}`,
      type: 'consultation' as const,
      title: `Consultation logged for ${petMap.get(c.petId)?.name ?? 'Patient'}`,
      subtitle: c.diagnosis,
      timestamp: c.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 8);

  const statusBreakdown = {
    requested: apptRows.filter((a) => a.status === 'pending').length,
    confirmed: apptRows.filter((a) => a.status === 'confirmed').length,
    rescheduled: apptRows.filter((a) => a.status === 'rescheduled').length,
    completed: apptRows.filter((a) => a.status === 'completed').length,
    cancelledOrRejected: apptRows.filter(
      (a) => a.status === 'cancelled' || a.status === 'rejected',
    ).length,
  };

  const weeklyActivity = Array.from({ length: 7 }, (_, idx) => {
    const date = addDaysToDateStr(todayIso, idx - 6);
    const appointmentsCount = apptRows.filter(
      (a) => (a.appointmentDate ?? a.scheduledAt.toISOString().slice(0, 10)) === date,
    ).length;
    const consultationsCount = consultationRows.filter((c) => c.consultationDate === date).length;
    return {
      date,
      label: date.slice(5),
      appointmentsCount,
      consultationsCount,
    };
  });

  const speciesCountsMap = new Map<string, number>();
  for (const pid of patientIds) {
    const cat = petMap.get(pid)?.category ?? 'Other Companion Animals';
    speciesCountsMap.set(cat, (speciesCountsMap.get(cat) ?? 0) + 1);
  }
  const speciesBreakdown = Array.from(speciesCountsMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    profile: profileSerialized,
    stats: {
      totalAssignedPatients: patientIds.size,
      todayAppointmentsCount: todaysAppointments.length,
      upcomingAppointmentsCount: upcomingAppointments.length,
      pendingRequestsCount: pendingRequests.length,
      completedConsultationsCount,
      followUpAppointmentsCount: followUpConsultations.length,
      availabilitySlotsCount: availabilityRows.length,
    },
    todaysSchedule: hydratedToday,
    upcomingAppointments: hydratedUpcoming,
    pendingRequests: hydratedPending,
    recentConsultations,
    recentActivity,
    analytics: {
      statusBreakdown,
      weeklyActivity,
      speciesBreakdown,
    },
    notifications: notifRows.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      category: n.category,
      isRead: n.isRead,
      actionUrl: n.actionUrl,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}
