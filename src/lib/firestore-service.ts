import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AccountStatus,
  AuthMeResponse,
  BusinessProfile,
  CareCompletionItem,
  CarePlannerDashboardResponse,
  CarePriority,
  CareReminderItem,
  CareReminderOverviewItem,
  CareRepeatRule,
  CareScheduleItem,
  CareTaskItem,
  CareTemplateItem,
  DashboardOverviewData,
  NotificationItem,
  PetDetailResponse,
  PetDocumentRecord,
  PetPhotoRecord,
  PetRecord,
  PetsListResponse,
  PetSpeciesCatalogItem,
  PetStatus,
  RepeatFrequency,
  SpeciesItem,
  UserProfile,
  UserRole,
  VerificationStatus,
  VeterinarianProfile,
} from '../types/petoo';
import { authFetch, db, handleFirestoreError, OperationType } from './firebase';
import {
  addDaysToDateStr,
  computeTaskOverdue,
  DEFAULT_CARE_TEMPLATES,
  DEFAULT_PET_SPECIES_CATALOG,
  DEFAULT_PLATFORM_SPECIES,
  diffDays,
  doesScheduleMatchDate,
  getTodayAndNowInTimezone,
  normalizeTimeString,
  validateTimezone,
  zonedDateTimeToUtc,
} from './petoo-catalog';

const ADMIN_EMAIL = '';

function newId(): string {
  return crypto.randomUUID();
}

function reqStr(val: string | null | undefined, maxLen: number, fallback = ''): string {
  const cleaned = (val ?? '').trim();
  if (!cleaned) return fallback.slice(0, maxLen);
  return cleaned.slice(0, maxLen);
}

function optStr(val: string | null | undefined, maxLen: number): string | null {
  if (val === undefined || val === null) return null;
  const cleaned = val.trim();
  return cleaned ? cleaned.slice(0, maxLen) : null;
}

function tsToIso(val: unknown): string {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

async function refreshSignedUrls(paths: string[]): Promise<Record<string, string>> {
  const unique = Array.from(new Set(paths.filter(Boolean)));
  if (unique.length === 0) return {};
  try {
    const res = await authFetch('/api/storage/refresh-urls', {
      method: 'POST',
      body: JSON.stringify({ paths: unique }),
    });
    if (!res.ok) return {};
    const body = (await res.json().catch(() => ({}))) as { urls?: Record<string, string> };
    return body.urls ?? {};
  } catch {
    return {};
  }
}

async function deleteStorageObjectSilent(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await authFetch('/api/storage/object', {
      method: 'DELETE',
      body: JSON.stringify({ storagePath }),
    });
  } catch {
    // Best-effort cleanup of binary payload
  }
}

// ============================================================================
// USER PROFILE, ONBOARDING, NOTIFICATIONS & PARTNER SYNC
// ============================================================================

export interface SyncUserPayload {
  fullName?: string;
  requestedRole?: 'pet_owner' | 'veterinarian' | 'business_owner';
  phone?: string;
  clinicName?: string;
  licenseNumber?: string;
  specialization?: string;
  businessName?: string;
  businessType?: string;
  city?: string;
}

function mapUserDoc(uid: string, data: Record<string, unknown>): UserProfile {
  return {
    id: uid,
    firebaseUid: String(data['firebaseUid'] ?? uid),
    email: String(data['email'] ?? ''),
    fullName: String(data['fullName'] ?? 'PetOo Member'),
    phone: (data['phone'] as string | null) ?? null,
    avatarUrl: (data['avatarUrl'] as string | null) ?? null,
    role: (data['role'] as UserRole) ?? 'pet_owner',
    emailVerified: Boolean(data['emailVerified']),
    accountStatus: (data['accountStatus'] as AccountStatus) ?? 'active',
    preferredLocale: String(data['preferredLocale'] ?? 'en-US'),
    createdAt: tsToIso(data['createdAt']),
    updatedAt: tsToIso(data['updatedAt']),
  };
}

function mapVetDoc(id: string, data: Record<string, unknown>): VeterinarianProfile {
  return {
    id,
    licenseNumber: (data['licenseNumber'] as string | null) ?? null,
    specialization: (data['specialization'] as string | null) ?? null,
    yearsExperience:
      typeof data['yearsExperience'] === 'number' ? data['yearsExperience'] : null,
    bio: (data['bio'] as string | null) ?? null,
    verificationStatus: (data['verificationStatus'] as VerificationStatus) ?? 'pending',
    clinicName: (data['clinicName'] as string | null) ?? null,
    clinicCity: (data['clinicCity'] as string | null) ?? null,
  };
}

function mapBusinessDoc(id: string, data: Record<string, unknown>): BusinessProfile {
  return {
    id,
    ownerId: String(data['ownerId'] ?? id),
    name: String(data['name'] ?? ''),
    businessType: String(data['businessType'] ?? 'Pet Care & Grooming'),
    description: (data['description'] as string | null) ?? null,
    address: (data['address'] as string | null) ?? null,
    city: (data['city'] as string | null) ?? null,
    phone: (data['phone'] as string | null) ?? null,
    email: (data['email'] as string | null) ?? null,
    website: (data['website'] as string | null) ?? null,
    registrationNumber: (data['registrationNumber'] as string | null) ?? null,
    verificationStatus: (data['verificationStatus'] as VerificationStatus) ?? 'pending',
  };
}

function mapNotificationDoc(id: string, data: Record<string, unknown>): NotificationItem {
  return {
    id,
    title: String(data['title'] ?? ''),
    message: String(data['message'] ?? ''),
    category: String(data['category'] ?? 'general'),
    isRead: Boolean(data['isRead']),
    actionUrl: (data['actionUrl'] as string | null) ?? null,
    createdAt: tsToIso(data['createdAt']),
  };
}

async function loadRoleDetailsAndNotifications(
  user: UserProfile,
): Promise<AuthMeResponse> {
  let veterinarianProfile: VeterinarianProfile | null = null;
  let businessProfile: BusinessProfile | null = null;

  if (user.role === 'veterinarian') {
    const vetPath = `veterinarians/${user.firebaseUid}`;
    try {
      const vetSnap = await getDoc(doc(db, 'veterinarians', user.firebaseUid));
      if (vetSnap.exists()) {
        veterinarianProfile = mapVetDoc(
          vetSnap.id,
          vetSnap.data() as Record<string, unknown>,
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, vetPath);
    }
  }

  if (user.role === 'business_owner') {
    const bizPath = `businesses/${user.firebaseUid}`;
    try {
      const bizSnap = await getDoc(doc(db, 'businesses', user.firebaseUid));
      if (bizSnap.exists()) {
        businessProfile = mapBusinessDoc(
          bizSnap.id,
          bizSnap.data() as Record<string, unknown>,
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, bizPath);
    }
  }

  let notifications: NotificationItem[] = [];
  try {
    const notifSnap = await getDocs(
      query(
        collection(db, 'notifications'),
        where('userId', '==', user.firebaseUid),
        limit(20),
      ),
    );
    notifications = notifSnap.docs
      .map((d) => mapNotificationDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 10);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }

  return {
    user,
    veterinarianProfile,
    businessProfile,
    notifications,
  };
}

export async function syncFirestoreUser(
  firebaseUser: FirebaseUser,
  payload?: SyncUserPayload,
): Promise<AuthMeResponse> {
  const uid = firebaseUser.uid;
  const email = reqStr(firebaseUser.email, 180, 'member@petoo.app');
  const emailVerified = Boolean(firebaseUser.emailVerified);
  const isConfiguredAdmin =
    Boolean(ADMIN_EMAIL) && email.toLowerCase() === ADMIN_EMAIL && emailVerified;

  const userRef = doc(db, 'users', uid);
  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (!existingSnap.exists()) {
    const assignedRole: UserRole = isConfiguredAdmin
      ? 'admin'
      : payload?.requestedRole ?? 'pet_owner';
    const fullName = reqStr(
      payload?.fullName ?? firebaseUser.displayName ?? email.split('@')[0],
      120,
      'PetOo Member',
    );

    const newUserDoc = {
      firebaseUid: uid,
      email,
      fullName,
      phone: optStr(payload?.phone, 40),
      avatarUrl: optStr(firebaseUser.photoURL, 1000),
      role: assignedRole,
      emailVerified,
      accountStatus: 'active',
      preferredLocale: 'en-US',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userRef, newUserDoc);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }

    if (assignedRole === 'veterinarian') {
      try {
        await setDoc(doc(db, 'veterinarians', uid), {
          userId: uid,
          userEmail: email,
          fullName,
          clinicName: optStr(payload?.clinicName, 150),
          clinicCity: optStr(payload?.city, 100),
          licenseNumber: optStr(payload?.licenseNumber, 80),
          specialization: optStr(payload?.specialization, 120) ?? 'General Companion Medicine',
          yearsExperience: null,
          bio: null,
          verificationStatus: 'pending',
          verifiedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `veterinarians/${uid}`);
      }
    } else if (assignedRole === 'business_owner') {
      try {
        await setDoc(doc(db, 'businesses', uid), {
          ownerId: uid,
          ownerName: fullName,
          ownerEmail: email,
          name: reqStr(payload?.businessName, 150, `${fullName}'s Pet Care`),
          businessType: reqStr(payload?.businessType, 100, 'Pet Care & Grooming'),
          description: null,
          address: null,
          city: optStr(payload?.city, 100),
          phone: optStr(payload?.phone, 40),
          email,
          website: null,
          registrationNumber: null,
          verificationStatus: 'pending',
          verifiedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `businesses/${uid}`);
      }
    }

    const notifId = newId();
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        userId: uid,
        title: 'Welcome to PetOo',
        message:
          assignedRole === 'pet_owner'
            ? 'Your PetOo account is ready. Add your companion profiles and build Smart Care routines.'
            : assignedRole === 'admin'
              ? 'Administrator console access is active.'
              : 'Your partner profile is saved and queued for administrator verification.',
        category: 'onboarding',
        isRead: false,
        actionUrl: '/dashboard',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
    }

    const createdSnap = await getDoc(userRef);
    const createdUser = mapUserDoc(
      uid,
      (createdSnap.data() as Record<string, unknown>) ?? newUserDoc,
    );
    return loadRoleDetailsAndNotifications(createdUser);
  }

  const existingData = existingSnap.data() as Record<string, unknown>;
  const updatePayload: Record<string, unknown> = {
    email,
    emailVerified,
    updatedAt: serverTimestamp(),
  };
  if (isConfiguredAdmin && existingData['role'] !== 'admin') {
    updatePayload['role'] = 'admin';
  }
  if (firebaseUser.photoURL && !existingData['avatarUrl']) {
    updatePayload['avatarUrl'] = optStr(firebaseUser.photoURL, 1000);
  }

  try {
    await updateDoc(userRef, updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  const freshSnap = await getDoc(userRef);
  const freshUser = mapUserDoc(uid, (freshSnap.data() as Record<string, unknown>) ?? existingData);
  return loadRoleDetailsAndNotifications(freshUser);
}

export async function getFirestoreUserProfile(
  firebaseUser: FirebaseUser,
): Promise<AuthMeResponse> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (!snap.exists()) {
    return syncFirestoreUser(firebaseUser);
  }

  const data = snap.data() as Record<string, unknown>;
  const isConfiguredAdmin =
    Boolean(ADMIN_EMAIL) &&
    (firebaseUser.email ?? '').trim().toLowerCase() === ADMIN_EMAIL &&
    Boolean(firebaseUser.emailVerified);

  if (
    Boolean(data['emailVerified']) !== Boolean(firebaseUser.emailVerified) ||
    (isConfiguredAdmin && data['role'] !== 'admin')
  ) {
    return syncFirestoreUser(firebaseUser);
  }

  const user = mapUserDoc(uid, data);
  return loadRoleDetailsAndNotifications(user);
}

export async function updateFirestoreProfile(
  firebaseUser: FirebaseUser,
  updates: {
    fullName?: string;
    phone?: string;
    preferredLocale?: string;
    clinicName?: string;
    licenseNumber?: string;
    specialization?: string;
    bio?: string;
    businessName?: string;
    businessType?: string;
    city?: string;
    description?: string;
  },
): Promise<AuthMeResponse> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const userPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.fullName !== undefined) {
    userPatch['fullName'] = reqStr(updates.fullName, 120, 'PetOo Member');
  }
  if (updates.phone !== undefined) {
    userPatch['phone'] = optStr(updates.phone, 40);
  }
  if (updates.preferredLocale !== undefined) {
    userPatch['preferredLocale'] = reqStr(updates.preferredLocale, 16, 'en-US');
  }

  try {
    await updateDoc(userRef, userPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  const freshUserSnap = await getDoc(userRef);
  const user = mapUserDoc(uid, freshUserSnap.data() as Record<string, unknown>);

  if (user.role === 'veterinarian') {
    const vetRef = doc(db, 'veterinarians', uid);
    const vetSnap = await getDoc(vetRef);
    const vetPatch: Record<string, unknown> = {
      fullName: user.fullName,
      updatedAt: serverTimestamp(),
    };
    if (updates.clinicName !== undefined) vetPatch['clinicName'] = optStr(updates.clinicName, 150);
    if (updates.city !== undefined) vetPatch['clinicCity'] = optStr(updates.city, 100);
    if (updates.licenseNumber !== undefined) {
      vetPatch['licenseNumber'] = optStr(updates.licenseNumber, 80);
    }
    if (updates.specialization !== undefined) {
      vetPatch['specialization'] = optStr(updates.specialization, 120);
    }
    if (updates.bio !== undefined) vetPatch['bio'] = optStr(updates.bio, 1000);

    try {
      if (vetSnap.exists()) {
        await updateDoc(vetRef, vetPatch);
      } else {
        await setDoc(vetRef, {
          userId: uid,
          userEmail: user.email,
          fullName: user.fullName,
          clinicName: optStr(updates.clinicName, 150),
          clinicCity: optStr(updates.city, 100),
          licenseNumber: optStr(updates.licenseNumber, 80),
          specialization: optStr(updates.specialization, 120) ?? 'General Companion Medicine',
          yearsExperience: null,
          bio: optStr(updates.bio, 1000),
          verificationStatus: 'pending',
          verifiedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `veterinarians/${uid}`);
    }
  } else if (user.role === 'business_owner') {
    const bizRef = doc(db, 'businesses', uid);
    const bizSnap = await getDoc(bizRef);
    const bizPatch: Record<string, unknown> = {
      ownerName: user.fullName,
      updatedAt: serverTimestamp(),
    };
    if (updates.businessName !== undefined) {
      bizPatch['name'] = reqStr(updates.businessName, 150, `${user.fullName}'s Pet Care`);
    }
    if (updates.businessType !== undefined) {
      bizPatch['businessType'] = reqStr(updates.businessType, 100, 'Pet Care & Grooming');
    }
    if (updates.city !== undefined) bizPatch['city'] = optStr(updates.city, 100);
    if (updates.description !== undefined) {
      bizPatch['description'] = optStr(updates.description, 1000);
    }

    try {
      if (bizSnap.exists()) {
        await updateDoc(bizRef, bizPatch);
      } else {
        await setDoc(bizRef, {
          ownerId: uid,
          ownerName: user.fullName,
          ownerEmail: user.email,
          name: reqStr(updates.businessName, 150, `${user.fullName}'s Pet Care`),
          businessType: reqStr(updates.businessType, 100, 'Pet Care & Grooming'),
          description: optStr(updates.description, 1000),
          address: null,
          city: optStr(updates.city, 100),
          phone: user.phone,
          email: user.email,
          website: null,
          registrationNumber: null,
          verificationStatus: 'pending',
          verifiedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${uid}`);
    }
  }

  return loadRoleDetailsAndNotifications(user);
}

// ============================================================================
// PUBLIC SPECIES DIRECTORY & LANDING CONTACT INQUIRIES
// ============================================================================

export async function listPlatformSpeciesFs(): Promise<SpeciesItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'species'), limit(60)));
    const customOrStored = snap.docs.map((d, idx) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: idx + 100,
        slug: String(data['slug'] ?? d.id),
        name: String(data['name'] ?? ''),
        category: String(data['category'] ?? ''),
        careDomain: String(data['careDomain'] ?? ''),
        description: String(data['description'] ?? ''),
        isActive: data['isActive'] !== false,
        metadataSchema: {},
      } satisfies SpeciesItem;
    });

    const seenSlugs = new Set(DEFAULT_PLATFORM_SPECIES.map((s) => s.slug));
    const merged = [...DEFAULT_PLATFORM_SPECIES];
    for (const item of customOrStored) {
      if (!seenSlugs.has(item.slug)) {
        seenSlugs.add(item.slug);
        merged.push(item);
      }
    }
    return merged.filter((s) => s.isActive);
  } catch {
    return DEFAULT_PLATFORM_SPECIES;
  }
}

export async function submitContactInquiryFs(input: {
  fullName: string;
  email: string;
  roleInterest: 'pet_owner' | 'veterinarian' | 'business_owner' | 'partner';
  message: string;
}): Promise<void> {
  const id = newId();
  try {
    await setDoc(doc(db, 'contactInquiries', id), {
      fullName: reqStr(input.fullName, 120),
      email: reqStr(input.email, 180),
      roleInterest: input.roleInterest,
      message: reqStr(input.message, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `contactInquiries/${id}`);
  }
}

// ============================================================================
// DASHBOARD OVERVIEW & ADMIN CONSOLE
// ============================================================================

export async function getFirestoreDashboardOverview(
  user: UserProfile,
): Promise<DashboardOverviewData> {
  const speciesList = await listPlatformSpeciesFs();
  const speciesCount = speciesList.length;

  if (user.role === 'admin') {
    try {
      const [usersSnap, vetsSnap, bizSnap, inqSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(
          query(
            collection(db, 'veterinarians'),
            where('verificationStatus', '==', 'pending'),
            limit(100),
          ),
        ),
        getDocs(
          query(
            collection(db, 'businesses'),
            where('verificationStatus', '==', 'pending'),
            limit(100),
          ),
        ),
        getDocs(query(collection(db, 'contactInquiries'), limit(100))),
      ]);
      return {
        speciesCount,
        totalUsers: usersSnap.size,
        pendingVetVerifications: vetsSnap.size,
        pendingBusinessVerifications: bizSnap.size,
        totalInquiries: inqSnap.size,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin-overview');
    }
  }

  try {
    const petsSnap = await getDocs(
      query(
        collection(db, 'pets'),
        where('ownerFirebaseUid', '==', user.firebaseUid),
        limit(100),
      ),
    );
    return {
      speciesCount,
      petCount: petsSnap.size,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'pets');
  }
}

export async function listAdminUsersFs(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs
      .map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function adminUpdateUserRoleAndStatusFs(
  adminUid: string,
  targetUserId: string,
  updates: { role?: UserRole; accountStatus?: AccountStatus },
): Promise<UserProfile> {
  const userRef = doc(db, 'users', targetUserId);
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.role) patch['role'] = updates.role;
  if (updates.accountStatus) patch['accountStatus'] = updates.accountStatus;

  try {
    await updateDoc(userRef, patch);
    if (updates.role === 'admin') {
      await setDoc(doc(db, 'admins', targetUserId), {
        uid: targetUserId,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else if (updates.role) {
      const adminMarkerRef = doc(db, 'admins', targetUserId);
      const markerSnap = await getDoc(adminMarkerRef);
      if (markerSnap.exists()) {
        await deleteDoc(adminMarkerRef);
      }
    }
    const updatedSnap = await getDoc(userRef);
    return mapUserDoc(targetUserId, updatedSnap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUserId}`);
  }
}

export interface AdminVetQueueItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  licenseNumber: string | null;
  specialization: string | null;
  verificationStatus: VerificationStatus;
  clinicName: string | null;
  createdAt: string;
}

export interface AdminBizQueueItem {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  name: string;
  businessType: string;
  city: string | null;
  verificationStatus: VerificationStatus;
  createdAt: string;
}

export interface AdminInquiryItem {
  id: string;
  fullName: string;
  email: string;
  roleInterest: string;
  message: string;
  createdAt: string;
}

export async function listAdminVerificationQueuesFs(): Promise<{
  veterinarians: AdminVetQueueItem[];
  businesses: AdminBizQueueItem[];
  inquiries: AdminInquiryItem[];
}> {
  try {
    const [vetSnap, bizSnap, inqSnap] = await Promise.all([
      getDocs(query(collection(db, 'veterinarians'), limit(100))),
      getDocs(query(collection(db, 'businesses'), limit(100))),
      getDocs(query(collection(db, 'contactInquiries'), limit(50))),
    ]);

    const veterinarians = vetSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          userId: String(data['userId'] ?? d.id),
          fullName: String(data['fullName'] ?? 'Veterinarian'),
          email: String(data['userEmail'] ?? ''),
          licenseNumber: (data['licenseNumber'] as string | null) ?? null,
          specialization: (data['specialization'] as string | null) ?? null,
          verificationStatus: (data['verificationStatus'] as VerificationStatus) ?? 'pending',
          clinicName: (data['clinicName'] as string | null) ?? null,
          createdAt: tsToIso(data['createdAt']),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const businesses = bizSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          ownerId: String(data['ownerId'] ?? d.id),
          ownerName: String(data['ownerName'] ?? 'Business Owner'),
          ownerEmail: String(data['ownerEmail'] ?? ''),
          name: String(data['name'] ?? ''),
          businessType: String(data['businessType'] ?? ''),
          city: (data['city'] as string | null) ?? null,
          verificationStatus: (data['verificationStatus'] as VerificationStatus) ?? 'pending',
          createdAt: tsToIso(data['createdAt']),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const inquiries = inqSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          fullName: String(data['fullName'] ?? ''),
          email: String(data['email'] ?? ''),
          roleInterest: String(data['roleInterest'] ?? ''),
          message: String(data['message'] ?? ''),
          createdAt: tsToIso(data['createdAt']),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { veterinarians, businesses, inquiries };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin-verifications');
  }
}

export async function adminVerifyVeterinarianFs(
  vetId: string,
  status: VerificationStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'veterinarians', vetId), {
      verificationStatus: status,
      verifiedAt: status === 'verified' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `veterinarians/${vetId}`);
  }
}

export async function adminVerifyBusinessFs(
  bizId: string,
  status: VerificationStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'businesses', bizId), {
      verificationStatus: status,
      verifiedAt: status === 'verified' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}`);
  }
}

export async function adminCreatePlatformSpeciesFs(input: {
  slug: string;
  name: string;
  category: string;
  careDomain: string;
  description: string;
}): Promise<SpeciesItem> {
  const cleanSlug = input.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .slice(0, 50);

  try {
    await setDoc(doc(db, 'species', cleanSlug), {
      slug: cleanSlug,
      name: reqStr(input.name, 80),
      category: reqStr(input.category, 60),
      careDomain: reqStr(input.careDomain, 200),
      description: reqStr(input.description, 500),
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: Date.now(),
      slug: cleanSlug,
      name: reqStr(input.name, 80),
      category: reqStr(input.category, 60),
      careDomain: reqStr(input.careDomain, 200),
      description: reqStr(input.description, 500),
      isActive: true,
      metadataSchema: { customSpecies: true },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `species/${cleanSlug}`);
  }
}

// ============================================================================
// PHASE 2: PET MANAGEMENT SYSTEM (FIRESTORE + SIGNED STORAGE BINARIES)
// ============================================================================

export async function listPetSpeciesCatalogFs(
  firebaseUid: string,
): Promise<PetSpeciesCatalogItem[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'petSpecies'),
        where('createdByFirebaseUid', '==', firebaseUid),
        limit(100),
      ),
    );
    const customItems: PetSpeciesCatalogItem[] = snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          category: String(data['category'] ?? 'Other Companion Animals'),
          speciesName: String(data['speciesName'] ?? ''),
          defaultBreeds: Array.isArray(data['defaultBreeds'])
            ? (data['defaultBreeds'] as unknown[]).map(String).slice(0, 20)
            : [],
          careHints: {
            supportsMicrochip: true,
            supportsSterilization: true,
            weightUnit: 'kg',
            activityLabel: 'Activity Level',
            habitatHint: 'Custom species care profile',
          },
          isCustom: true,
          isActive: data['isActive'] !== false,
          createdAt: tsToIso(data['createdAt']),
        };
      })
      .filter((item) => item.isActive);

    return [...DEFAULT_PET_SPECIES_CATALOG, ...customItems];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'petSpecies');
  }
}

export async function createCustomPetSpeciesFs(
  firebaseUid: string,
  input: { category: string; speciesName: string; defaultBreeds?: string[] },
): Promise<PetSpeciesCatalogItem> {
  const cleanCat = reqStr(input.category, 80);
  const cleanSpecies = reqStr(input.speciesName, 100);
  const existing = (await listPetSpeciesCatalogFs(firebaseUid)).find(
    (item) =>
      item.category.toLowerCase() === cleanCat.toLowerCase() &&
      item.speciesName.toLowerCase() === cleanSpecies.toLowerCase(),
  );
  if (existing) return existing;

  const id = newId();
  const breeds = (input.defaultBreeds ?? [])
    .map((b) => b.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 20);

  try {
    await setDoc(doc(db, 'petSpecies', id), {
      category: cleanCat,
      speciesName: cleanSpecies,
      defaultBreeds: breeds,
      isCustom: true,
      createdByFirebaseUid: firebaseUid,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      category: cleanCat,
      speciesName: cleanSpecies,
      defaultBreeds: breeds,
      careHints: {
        supportsMicrochip: true,
        supportsSterilization: true,
        weightUnit: 'kg',
        activityLabel: 'Activity Level',
        habitatHint: 'Custom species care profile',
      },
      isCustom: true,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `petSpecies/${id}`);
  }
}

export interface PetPayloadInput {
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
  acquisitionType?: string | null;
  acquisitionDate?: string | null;
  previousOwnerInfo?: string | null;
  foodPreferences?: string | null;
  dietaryRestrictions?: string | null;
  allergies?: string | null;
  specialCareRequirements?: string | null;
  activityLevel?: string | null;
  description?: string | null;
  sterilizationStatus?: string | null;
  emergencyContact?: string | null;
  petStatus?: PetStatus;
}

function mapPetDoc(id: string, data: Record<string, unknown>): PetRecord {
  return {
    id,
    ownerId: String(data['ownerId'] ?? ''),
    ownerFirebaseUid: String(data['ownerFirebaseUid'] ?? ''),
    name: String(data['name'] ?? ''),
    category: String(data['category'] ?? ''),
    species: String(data['species'] ?? ''),
    breed: (data['breed'] as string | null) ?? null,
    gender: (data['gender'] as string | null) ?? null,
    dateOfBirth: (data['dateOfBirth'] as string | null) ?? null,
    approximateAge: (data['approximateAge'] as string | null) ?? null,
    color: (data['color'] as string | null) ?? null,
    weight: (data['weight'] as string | null) ?? null,
    microchipId: (data['microchipId'] as string | null) ?? null,
    acquisitionType: (data['acquisitionType'] as string | null) ?? null,
    acquisitionDate: (data['acquisitionDate'] as string | null) ?? null,
    previousOwnerInfo: (data['previousOwnerInfo'] as string | null) ?? null,
    foodPreferences: (data['foodPreferences'] as string | null) ?? null,
    dietaryRestrictions: (data['dietaryRestrictions'] as string | null) ?? null,
    allergies: (data['allergies'] as string | null) ?? null,
    specialCareRequirements: (data['specialCareRequirements'] as string | null) ?? null,
    activityLevel: (data['activityLevel'] as string | null) ?? null,
    description: (data['description'] as string | null) ?? null,
    sterilizationStatus: (data['sterilizationStatus'] as string | null) ?? null,
    emergencyContact: (data['emergencyContact'] as string | null) ?? null,
    petStatus: (data['petStatus'] as PetStatus) ?? 'Active',
    primaryPhotoUrl: (data['primaryPhotoUrl'] as string | null) ?? null,
    createdAt: tsToIso(data['createdAt']),
    updatedAt: tsToIso(data['updatedAt']),
  };
}

export async function listOwnerPetsFs(
  firebaseUid: string,
  filters?: { search?: string; category?: string; status?: string },
): Promise<PetsListResponse> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'pets'),
        where('ownerFirebaseUid', '==', firebaseUid),
        limit(100),
      ),
    );
    const allPets = snap.docs
      .map((d) => mapPetDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    // Refresh any expiring signed media URLs encoded from storage paths
    const urlPathPairs: Array<{ petIdx: number; path: string }> = [];
    allPets.forEach((pet, idx) => {
      if (pet.primaryPhotoUrl?.startsWith('/api/storage/signed?')) {
        const qs = pet.primaryPhotoUrl.split('?')[1] ?? '';
        const p = new URLSearchParams(qs).get('path');
        if (p) urlPathPairs.push({ petIdx: idx, path: p });
      }
    });
    if (urlPathPairs.length > 0) {
      const freshMap = await refreshSignedUrls(urlPathPairs.map((x) => x.path));
      for (const pair of urlPathPairs) {
        if (freshMap[pair.path]) {
          allPets[pair.petIdx].primaryPhotoUrl = freshMap[pair.path];
        }
      }
    }

    const categoryCounts: Record<string, number> = {};
    for (const pet of allPets) {
      categoryCounts[pet.category] = (categoryCounts[pet.category] ?? 0) + 1;
    }

    const search = filters?.search?.trim().toLowerCase() ?? '';
    const category = filters?.category?.trim() ?? '';
    const status = filters?.status?.trim() ?? '';

    const filtered = allPets.filter((pet) => {
      if (category && category !== 'All' && pet.category !== category) return false;
      if (status && status !== 'All' && pet.petStatus !== status) return false;
      if (search) {
        const haystack = [pet.name, pet.category, pet.species, pet.breed ?? '', pet.color ?? '']
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    return {
      pets: filtered,
      summary: {
        totalPets: allPets.length,
        categoryCounts,
        recentPets: allPets.slice(0, 4),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'pets');
  }
}

function sanitizePetDocPayload(firebaseUid: string, input: PetPayloadInput, isCreate: boolean) {
  return {
    ownerId: firebaseUid,
    ownerFirebaseUid: firebaseUid,
    name: reqStr(input.name, 100),
    category: reqStr(input.category, 80),
    species: reqStr(input.species, 100),
    breed: optStr(input.breed, 120),
    gender: optStr(input.gender, 40),
    dateOfBirth: optStr(input.dateOfBirth, 30),
    approximateAge: optStr(input.approximateAge, 60),
    color: optStr(input.color, 80),
    weight: optStr(input.weight, 40),
    microchipId: optStr(input.microchipId, 80),
    acquisitionType: optStr(input.acquisitionType, 60),
    acquisitionDate: optStr(input.acquisitionDate, 30),
    previousOwnerInfo: optStr(input.previousOwnerInfo, 500),
    foodPreferences: optStr(input.foodPreferences, 500),
    dietaryRestrictions: optStr(input.dietaryRestrictions, 500),
    allergies: optStr(input.allergies, 500),
    specialCareRequirements: optStr(input.specialCareRequirements, 1000),
    activityLevel: optStr(input.activityLevel, 60),
    description: optStr(input.description, 2000),
    sterilizationStatus: optStr(input.sterilizationStatus, 60),
    emergencyContact: optStr(input.emergencyContact, 200),
    petStatus: input.petStatus ?? 'Active',
    ...(isCreate ? { primaryPhotoUrl: null, createdAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };
}

export async function createOwnerPetFs(
  firebaseUid: string,
  input: PetPayloadInput,
): Promise<PetRecord> {
  const id = newId();
  const payload = sanitizePetDocPayload(firebaseUid, input, true);
  try {
    await setDoc(doc(db, 'pets', id), payload);
    const snap = await getDoc(doc(db, 'pets', id));
    return mapPetDoc(id, (snap.data() as Record<string, unknown>) ?? payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `pets/${id}`);
  }
}

export async function getOwnerPetByIdFs(
  firebaseUid: string,
  petId: string,
): Promise<PetDetailResponse | null> {
  try {
    const petSnap = await getDoc(doc(db, 'pets', petId));
    if (!petSnap.exists()) return null;
    const petData = petSnap.data() as Record<string, unknown>;
    if (petData['ownerFirebaseUid'] !== firebaseUid) return null;

    const [photosSnap, docsSnap] = await Promise.all([
      getDocs(query(collection(db, 'pets', petId, 'photos'), limit(50))),
      getDocs(query(collection(db, 'pets', petId, 'documents'), limit(50))),
    ]);

    const rawPhotos: PetPhotoRecord[] = photosSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          petId,
          ownerFirebaseUid: String(data['ownerFirebaseUid'] ?? firebaseUid),
          storagePath: String(data['storagePath'] ?? ''),
          mimeType: String(data['mimeType'] ?? 'image/jpeg'),
          byteSize: Number(data['byteSize'] ?? 0),
          isPrimary: Boolean(data['isPrimary']),
          signedUrl: String(data['signedUrl'] ?? ''),
          createdAt: tsToIso(data['createdAt']),
        };
      })
      .sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    const rawDocs: PetDocumentRecord[] = docsSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          petId,
          ownerFirebaseUid: String(data['ownerFirebaseUid'] ?? firebaseUid),
          documentName: String(data['documentName'] ?? 'Document'),
          documentType: String(data['documentType'] ?? 'Care Record'),
          storagePath: String(data['storagePath'] ?? ''),
          mimeType: String(data['mimeType'] ?? 'application/pdf'),
          byteSize: Number(data['byteSize'] ?? 0),
          signedUrl: String(data['signedUrl'] ?? ''),
          createdAt: tsToIso(data['createdAt']),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const allPaths = [
      ...rawPhotos.map((p) => p.storagePath),
      ...rawDocs.map((d) => d.storagePath),
    ];
    const freshUrls = await refreshSignedUrls(allPaths);

    const photos = rawPhotos.map((p) => ({
      ...p,
      signedUrl: freshUrls[p.storagePath] ?? p.signedUrl,
    }));
    const documents = rawDocs.map((d) => ({
      ...d,
      signedUrl: freshUrls[d.storagePath] ?? d.signedUrl,
    }));

    const pet = mapPetDoc(petSnap.id, petData);
    pet.primaryPhotoUrl = photos[0]?.signedUrl ?? pet.primaryPhotoUrl;

    return { pet, photos, documents };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `pets/${petId}`);
  }
}

export async function updateOwnerPetFs(
  firebaseUid: string,
  petId: string,
  input: Partial<PetPayloadInput>,
): Promise<PetDetailResponse | null> {
  const petRef = doc(db, 'pets', petId);
  try {
    const existingSnap = await getDoc(petRef);
    if (!existingSnap.exists()) return null;
    const existingData = existingSnap.data() as Record<string, unknown>;
    if (existingData['ownerFirebaseUid'] !== firebaseUid) return null;

    const patch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (input.name !== undefined) patch['name'] = reqStr(input.name, 100);
    if (input.category !== undefined) patch['category'] = reqStr(input.category, 80);
    if (input.species !== undefined) patch['species'] = reqStr(input.species, 100);
    if (input.breed !== undefined) patch['breed'] = optStr(input.breed, 120);
    if (input.gender !== undefined) patch['gender'] = optStr(input.gender, 40);
    if (input.dateOfBirth !== undefined) patch['dateOfBirth'] = optStr(input.dateOfBirth, 30);
    if (input.approximateAge !== undefined) patch['approximateAge'] = optStr(input.approximateAge, 60);
    if (input.color !== undefined) patch['color'] = optStr(input.color, 80);
    if (input.weight !== undefined) patch['weight'] = optStr(input.weight, 40);
    if (input.microchipId !== undefined) patch['microchipId'] = optStr(input.microchipId, 80);
    if (input.acquisitionType !== undefined) patch['acquisitionType'] = optStr(input.acquisitionType, 60);
    if (input.acquisitionDate !== undefined) patch['acquisitionDate'] = optStr(input.acquisitionDate, 30);
    if (input.previousOwnerInfo !== undefined) {
      patch['previousOwnerInfo'] = optStr(input.previousOwnerInfo, 500);
    }
    if (input.foodPreferences !== undefined) patch['foodPreferences'] = optStr(input.foodPreferences, 500);
    if (input.dietaryRestrictions !== undefined) {
      patch['dietaryRestrictions'] = optStr(input.dietaryRestrictions, 500);
    }
    if (input.allergies !== undefined) patch['allergies'] = optStr(input.allergies, 500);
    if (input.specialCareRequirements !== undefined) {
      patch['specialCareRequirements'] = optStr(input.specialCareRequirements, 1000);
    }
    if (input.activityLevel !== undefined) patch['activityLevel'] = optStr(input.activityLevel, 60);
    if (input.description !== undefined) patch['description'] = optStr(input.description, 2000);
    if (input.sterilizationStatus !== undefined) {
      patch['sterilizationStatus'] = optStr(input.sterilizationStatus, 60);
    }
    if (input.emergencyContact !== undefined) patch['emergencyContact'] = optStr(input.emergencyContact, 200);
    if (input.petStatus !== undefined) patch['petStatus'] = input.petStatus;

    await updateDoc(petRef, patch);
    return getOwnerPetByIdFs(firebaseUid, petId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `pets/${petId}`);
  }
}

export async function deleteOwnerPetFs(firebaseUid: string, petId: string): Promise<void> {
  try {
    const [photosSnap, docsSnap, tasksSnap, schedSnap, remSnap, compSnap] = await Promise.all([
      getDocs(query(collection(db, 'pets', petId, 'photos'), limit(50))),
      getDocs(query(collection(db, 'pets', petId, 'documents'), limit(50))),
      getDocs(
        query(
          collection(db, 'careTasks'),
          where('ownerFirebaseUid', '==', firebaseUid),
          where('petId', '==', petId),
          limit(200),
        ),
      ),
      getDocs(
        query(
          collection(db, 'careSchedules'),
          where('ownerFirebaseUid', '==', firebaseUid),
          where('petId', '==', petId),
          limit(100),
        ),
      ),
      getDocs(
        query(
          collection(db, 'careReminders'),
          where('ownerFirebaseUid', '==', firebaseUid),
          limit(200),
        ),
      ),
      getDocs(
        query(
          collection(db, 'careTaskCompletions'),
          where('ownerFirebaseUid', '==', firebaseUid),
          where('petId', '==', petId),
          limit(200),
        ),
      ),
    ]);

    const taskIds = new Set(tasksSnap.docs.map((d) => d.id));
    const storageDeletes: Array<Promise<void>> = [];

    for (const p of photosSnap.docs) {
      const sp = p.data()['storagePath'];
      if (typeof sp === 'string') storageDeletes.push(deleteStorageObjectSilent(sp));
    }
    for (const d of docsSnap.docs) {
      const sp = d.data()['storagePath'];
      if (typeof sp === 'string') storageDeletes.push(deleteStorageObjectSilent(sp));
    }
    await Promise.all(storageDeletes);

    const refsToDelete = [
      ...photosSnap.docs.map((d) => d.ref),
      ...docsSnap.docs.map((d) => d.ref),
      ...remSnap.docs.filter((d) => taskIds.has(String(d.data()['taskId'] ?? ''))).map((d) => d.ref),
      ...compSnap.docs.map((d) => d.ref),
      ...tasksSnap.docs.map((d) => d.ref),
      ...schedSnap.docs.map((d) => d.ref),
      doc(db, 'pets', petId),
    ];

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `pets/${petId}`);
  }
}

export async function uploadPetPhotoFs(
  firebaseUid: string,
  petId: string,
  file: File,
  replacePrimary = false,
): Promise<PetPhotoRecord> {
  const form = new FormData();
  form.append('petId', petId);
  form.append('photo', file);

  const res = await authFetch('/api/storage/upload-photo', {
    method: 'POST',
    body: form,
  });
  const body = (await res.json().catch(() => ({}))) as {
    storagePath?: string;
    mimeType?: string;
    byteSize?: number;
    signedUrl?: string;
    error?: string;
  };
  if (!res.ok || !body.storagePath || !body.signedUrl) {
    throw new Error(body.error || 'Unable to upload pet photo.');
  }

  const photoId = newId();
  try {
    const existingPhotosSnap = await getDocs(
      query(collection(db, 'pets', petId, 'photos'), limit(50)),
    );

    if (replacePrimary) {
      for (const p of existingPhotosSnap.docs) {
        if (p.data()['isPrimary']) {
          const oldPath = p.data()['storagePath'];
          if (typeof oldPath === 'string') await deleteStorageObjectSilent(oldPath);
          await deleteDoc(p.ref);
        }
      }
    } else {
      for (const p of existingPhotosSnap.docs) {
        if (p.data()['isPrimary']) {
          await updateDoc(p.ref, { isPrimary: false });
        }
      }
    }

    const photoData = {
      petId,
      ownerFirebaseUid: firebaseUid,
      storagePath: body.storagePath.slice(0, 500),
      mimeType: (body.mimeType ?? 'image/jpeg').slice(0, 60),
      byteSize: Number(body.byteSize ?? file.size),
      isPrimary: true,
      signedUrl: body.signedUrl.slice(0, 1000),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'pets', petId, 'photos', photoId), photoData);
    await updateDoc(doc(db, 'pets', petId), {
      primaryPhotoUrl: body.signedUrl.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });

    return {
      id: photoId,
      petId,
      ownerFirebaseUid: firebaseUid,
      storagePath: photoData.storagePath,
      mimeType: photoData.mimeType,
      byteSize: photoData.byteSize,
      isPrimary: true,
      signedUrl: photoData.signedUrl,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `pets/${petId}/photos/${photoId}`);
  }
}

export async function setPrimaryPetPhotoFs(
  petId: string,
  photoId: string,
): Promise<void> {
  try {
    const photosSnap = await getDocs(
      query(collection(db, 'pets', petId, 'photos'), limit(50)),
    );
    let targetUrl: string | null = null;
    for (const p of photosSnap.docs) {
      const isTarget = p.id === photoId;
      if (isTarget) {
        targetUrl = String(p.data()['signedUrl'] ?? '');
      }
      if (Boolean(p.data()['isPrimary']) !== isTarget) {
        await updateDoc(p.ref, { isPrimary: isTarget });
      }
    }
    if (targetUrl) {
      await updateDoc(doc(db, 'pets', petId), {
        primaryPhotoUrl: targetUrl.slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `pets/${petId}/photos/${photoId}`);
  }
}

export async function removePetPhotoFs(petId: string, photoId: string): Promise<void> {
  try {
    const photosSnap = await getDocs(
      query(collection(db, 'pets', petId, 'photos'), limit(50)),
    );
    const targetDoc = photosSnap.docs.find((d) => d.id === photoId);
    if (!targetDoc) return;

    const sp = targetDoc.data()['storagePath'];
    const wasPrimary = Boolean(targetDoc.data()['isPrimary']);
    if (typeof sp === 'string') {
      await deleteStorageObjectSilent(sp);
    }
    await deleteDoc(targetDoc.ref);

    if (wasPrimary) {
      const remaining = photosSnap.docs
        .filter((d) => d.id !== photoId)
        .sort((a, b) =>
          tsToIso(b.data()['createdAt']).localeCompare(tsToIso(a.data()['createdAt'])),
        );
      if (remaining[0]) {
        const nextUrl = String(remaining[0].data()['signedUrl'] ?? '');
        await updateDoc(remaining[0].ref, { isPrimary: true });
        await updateDoc(doc(db, 'pets', petId), {
          primaryPhotoUrl: nextUrl.slice(0, 1000) || null,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'pets', petId), {
          primaryPhotoUrl: null,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `pets/${petId}/photos/${photoId}`);
  }
}

export async function uploadPetDocumentFs(
  firebaseUid: string,
  petId: string,
  file: File,
  documentName: string,
  documentType: string,
): Promise<PetDocumentRecord> {
  const form = new FormData();
  form.append('petId', petId);
  form.append('document', file);

  const res = await authFetch('/api/storage/upload-document', {
    method: 'POST',
    body: form,
  });
  const body = (await res.json().catch(() => ({}))) as {
    storagePath?: string;
    mimeType?: string;
    byteSize?: number;
    signedUrl?: string;
    error?: string;
  };
  if (!res.ok || !body.storagePath || !body.signedUrl) {
    throw new Error(body.error || 'Unable to upload pet document.');
  }

  const docId = newId();
  try {
    const docPayload = {
      petId,
      ownerFirebaseUid: firebaseUid,
      documentName: reqStr(documentName || file.name, 120, 'Care Document'),
      documentType: reqStr(documentType, 60, 'Care Record'),
      storagePath: body.storagePath.slice(0, 500),
      mimeType: (body.mimeType ?? 'application/pdf').slice(0, 60),
      byteSize: Number(body.byteSize ?? file.size),
      signedUrl: body.signedUrl.slice(0, 1000),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'pets', petId, 'documents', docId), docPayload);
    return {
      id: docId,
      petId,
      ownerFirebaseUid: firebaseUid,
      documentName: docPayload.documentName,
      documentType: docPayload.documentType,
      storagePath: docPayload.storagePath,
      mimeType: docPayload.mimeType,
      byteSize: docPayload.byteSize,
      signedUrl: docPayload.signedUrl,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `pets/${petId}/documents/${docId}`);
  }
}

export async function removePetDocumentFs(petId: string, docId: string): Promise<void> {
  try {
    const docRef = doc(db, 'pets', petId, 'documents', docId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const sp = snap.data()['storagePath'];
    if (typeof sp === 'string') {
      await deleteStorageObjectSilent(sp);
    }
    await deleteDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `pets/${petId}/documents/${docId}`);
  }
}

// ============================================================================
// PHASE 3: SMART CARE PLANNER (FIRESTORE)
// ============================================================================

export async function listCareTemplatesFs(
  firebaseUid: string,
  speciesCategory?: string,
): Promise<CareTemplateItem[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'careTemplates'),
        where('ownerFirebaseUid', '==', firebaseUid),
        limit(100),
      ),
    );
    const custom: CareTemplateItem[] = snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          speciesCategory: String(data['speciesCategory'] ?? 'Other Companion Animals'),
          speciesName: String(data['speciesName'] ?? 'Companion'),
          taskType: String(data['taskType'] ?? 'General Care'),
          title: String(data['title'] ?? ''),
          description: (data['description'] as string | null) ?? null,
          defaultPriority: (data['defaultPriority'] as CarePriority) ?? 'Medium',
          suggestedFrequency:
            (data['suggestedFrequency'] as 'daily' | 'weekly' | 'monthly' | null) ?? null,
          isCustom: true,
          ownerFirebaseUid: firebaseUid,
          isActive: data['isActive'] !== false,
          createdAt: tsToIso(data['createdAt']),
        };
      })
      .filter((t) => t.isActive)
      .sort((a, b) => a.title.localeCompare(b.title));

    const combined = [...custom, ...DEFAULT_CARE_TEMPLATES];
    if (speciesCategory && speciesCategory !== 'All') {
      return combined.filter((t) => t.speciesCategory === speciesCategory || t.isCustom);
    }
    return combined;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'careTemplates');
  }
}

export async function createCustomCareTemplateFs(
  firebaseUid: string,
  input: {
    speciesCategory: string;
    speciesName: string;
    taskType: string;
    title: string;
    description?: string | null;
    defaultPriority?: CarePriority;
    suggestedFrequency?: 'daily' | 'weekly' | 'monthly' | null;
  },
): Promise<CareTemplateItem> {
  const id = newId();
  const payload = {
    speciesCategory: reqStr(input.speciesCategory, 80, 'Other Companion Animals'),
    speciesName: reqStr(input.speciesName, 100, 'Companion'),
    taskType: reqStr(input.taskType, 80, 'General Care'),
    title: reqStr(input.title, 140),
    description: optStr(input.description, 1000),
    defaultPriority: input.defaultPriority ?? 'Medium',
    suggestedFrequency: input.suggestedFrequency ?? null,
    isCustom: true,
    ownerFirebaseUid: firebaseUid,
    isActive: true,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'careTemplates', id), payload);
    return {
      ...payload,
      id,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `careTemplates/${id}`);
  }
}

export async function deleteCustomCareTemplateFs(templateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'careTemplates', templateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `careTemplates/${templateId}`);
  }
}

function sanitizeRepeatRule(
  frequency: RepeatFrequency,
  rule?: CareRepeatRule,
): CareRepeatRule {
  if (frequency === 'custom_interval') {
    return {
      intervalDays: Math.max(1, Math.min(365, Math.floor(Number(rule?.intervalDays ?? 2) || 2))),
    };
  }
  if (frequency === 'weekdays' || frequency === 'weekly') {
    const days = Array.isArray(rule?.weekdays)
      ? rule!.weekdays
          .map((d) => Math.floor(Number(d)))
          .filter((d) => d >= 0 && d <= 6)
          .slice(0, 7)
      : [1, 3, 5];
    return { weekdays: days };
  }
  if (frequency === 'monthly') {
    return {
      dayOfMonth: Math.max(1, Math.min(31, Math.floor(Number(rule?.dayOfMonth ?? 1) || 1))),
    };
  }
  return {};
}

interface RawScheduleDoc {
  id: string;
  petId: string;
  ownerFirebaseUid: string;
  taskType: string;
  title: string;
  description: string | null;
  scheduledTime: string | null;
  priority: CarePriority;
  repeatFrequency: RepeatFrequency;
  repeatRule: CareRepeatRule;
  startDate: string;
  endDate: string | null;
  timezone: string;
  isActive: boolean;
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  createdAt: string;
  updatedAt: string;
}

async function materializeScheduleWindowFs(
  schedule: RawScheduleDoc,
  windowStart: string,
  windowEnd: string,
  existingTaskIds: Set<string>,
): Promise<number> {
  if (!schedule.isActive) return 0;

  const effectiveStart = schedule.startDate > windowStart ? schedule.startDate : windowStart;
  const effectiveEnd =
    schedule.endDate && schedule.endDate < windowEnd ? schedule.endDate : windowEnd;

  if (effectiveStart > effectiveEnd) return 0;

  const totalSpan = diffDays(effectiveStart, effectiveEnd);
  const cappedSpan = Math.min(totalSpan, 120);

  const tasksToCreate: Array<{ id: string; scheduledDate: string }> = [];
  for (let i = 0; i <= cappedSpan; i += 1) {
    const candidate = addDaysToDateStr(effectiveStart, i);
    if (!doesScheduleMatchDate(schedule, candidate)) continue;
    const deterministicId = `${schedule.id}_${candidate}`;
    if (!existingTaskIds.has(deterministicId)) {
      tasksToCreate.push({ id: deterministicId, scheduledDate: candidate });
      existingTaskIds.add(deterministicId);
    }
  }

  if (tasksToCreate.length === 0) return 0;

  // Step 1: Write careTasks in chunks (parent pet is already committed)
  for (let i = 0; i < tasksToCreate.length; i += 400) {
    const chunk = tasksToCreate.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(db, 'careTasks', item.id), {
        petId: schedule.petId,
        ownerFirebaseUid: schedule.ownerFirebaseUid,
        title: schedule.title.slice(0, 140),
        description: schedule.description ? schedule.description.slice(0, 1500) : null,
        taskType: schedule.taskType.slice(0, 80),
        scheduledDate: item.scheduledDate,
        scheduledTime: schedule.scheduledTime,
        timezone: schedule.timezone.slice(0, 80),
        priority: schedule.priority,
        status: 'pending',
        scheduleId: schedule.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }

  // Step 2: Write careReminders after tasks are committed so parent get() passes rules
  if (schedule.reminderEnabled) {
    const offsetMs = Math.max(0, schedule.reminderMinutesBefore ?? 30) * 60_000;
    for (let i = 0; i < tasksToCreate.length; i += 400) {
      const chunk = tasksToCreate.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const dueUtc = zonedDateTimeToUtc(
          item.scheduledDate,
          schedule.scheduledTime,
          schedule.timezone,
        );
        const reminderAt = new Date(dueUtc.getTime() - offsetMs);
        const remId = `${item.id}_rem`;
        batch.set(doc(db, 'careReminders', remId), {
          taskId: item.id,
          ownerFirebaseUid: schedule.ownerFirebaseUid,
          reminderTime: Timestamp.fromDate(reminderAt),
          notificationEnabled: true,
          reminderStatus: 'pending',
          channel: 'in_app',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  }

  return tasksToCreate.length;
}

export async function getCarePlannerDashboardFs(
  firebaseUid: string,
  options: {
    timezone?: string;
    petId?: string;
    windowStart?: string;
    windowEnd?: string;
  } = {},
): Promise<CarePlannerDashboardResponse> {
  const tz = validateTimezone(options.timezone);
  const { todayDate } = getTodayAndNowInTimezone(tz);
  const windowStart = options.windowStart || addDaysToDateStr(todayDate, -30);
  const windowEnd = options.windowEnd || addDaysToDateStr(todayDate, 45);

  try {
    const [petsResult, schedSnap, taskSnap] = await Promise.all([
      listOwnerPetsFs(firebaseUid),
      getDocs(
        query(
          collection(db, 'careSchedules'),
          where('ownerFirebaseUid', '==', firebaseUid),
          limit(100),
        ),
      ),
      getDocs(
        query(
          collection(db, 'careTasks'),
          where('ownerFirebaseUid', '==', firebaseUid),
          limit(200),
        ),
      ),
    ]);

    const petIdSet = new Set(petsResult.pets.map((p) => p.id));
    const existingTaskIds = new Set(taskSnap.docs.map((d) => d.id));

    const allSchedules: RawScheduleDoc[] = schedSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        petId: String(data['petId'] ?? ''),
        ownerFirebaseUid: firebaseUid,
        taskType: String(data['taskType'] ?? 'General Care'),
        title: String(data['title'] ?? ''),
        description: (data['description'] as string | null) ?? null,
        scheduledTime: (data['scheduledTime'] as string | null) ?? null,
        priority: (data['priority'] as CarePriority) ?? 'Medium',
        repeatFrequency: (data['repeatFrequency'] as RepeatFrequency) ?? 'daily',
        repeatRule: (data['repeatRule'] as CareRepeatRule) ?? {},
        startDate: String(data['startDate'] ?? todayDate),
        endDate: (data['endDate'] as string | null) ?? null,
        timezone: String(data['timezone'] ?? tz),
        isActive: Boolean(data['isActive']),
        reminderEnabled: Boolean(data['reminderEnabled']),
        reminderMinutesBefore: Number(data['reminderMinutesBefore'] ?? 30),
        createdAt: tsToIso(data['createdAt']),
        updatedAt: tsToIso(data['updatedAt']),
      };
    });

    let materializedAny = false;
    for (const sched of allSchedules) {
      if (!sched.isActive) continue;
      if (!petIdSet.has(sched.petId)) continue;
      if (sched.startDate > windowEnd) continue;
      if (sched.endDate && sched.endDate < windowStart) continue;
      const insertedCount = await materializeScheduleWindowFs(
        sched,
        windowStart,
        windowEnd,
        existingTaskIds,
      );
      if (insertedCount > 0) materializedAny = true;
    }

    const [finalTaskSnap, reminderSnap, completionSnap] = await Promise.all([
      materializedAny
        ? getDocs(
            query(
              collection(db, 'careTasks'),
              where('ownerFirebaseUid', '==', firebaseUid),
              limit(200),
            ),
          )
        : Promise.resolve(taskSnap),
      getDocs(
        query(
          collection(db, 'careReminders'),
          where('ownerFirebaseUid', '==', firebaseUid),
          limit(200),
        ),
      ),
      getDocs(
        query(
          collection(db, 'careTaskCompletions'),
          where('ownerFirebaseUid', '==', firebaseUid),
          limit(100),
        ),
      ),
    ]);

    const petMap = new Map(petsResult.pets.map((p) => [p.id, p]));
    const filterPetId = options.petId && options.petId !== 'all' ? options.petId : null;

    const rawTasks = finalTaskSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          petId: String(data['petId'] ?? ''),
          ownerFirebaseUid: firebaseUid,
          title: String(data['title'] ?? ''),
          description: (data['description'] as string | null) ?? null,
          taskType: String(data['taskType'] ?? 'General Care'),
          scheduledDate: String(data['scheduledDate'] ?? todayDate),
          scheduledTime: (data['scheduledTime'] as string | null) ?? null,
          timezone: String(data['timezone'] ?? tz),
          priority: (data['priority'] as CarePriority) ?? 'Medium',
          status: (data['status'] as 'pending' | 'completed') ?? 'pending',
          scheduleId: (data['scheduleId'] as string | null) ?? null,
          createdAt: tsToIso(data['createdAt']),
          updatedAt: tsToIso(data['updatedAt']),
        };
      })
      .filter((t) => (!filterPetId ? true : t.petId === filterPetId))
      .sort((a, b) => {
        const dCmp = a.scheduledDate.localeCompare(b.scheduledDate);
        if (dCmp !== 0) return dCmp;
        const tCmp = (a.scheduledTime ?? '').localeCompare(b.scheduledTime ?? '');
        if (tCmp !== 0) return tCmp;
        return b.createdAt.localeCompare(a.createdAt);
      });

    const reminderRows: CareReminderItem[] = reminderSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          taskId: String(data['taskId'] ?? ''),
          ownerFirebaseUid: firebaseUid,
          reminderTime: tsToIso(data['reminderTime']),
          notificationEnabled: Boolean(data['notificationEnabled']),
          reminderStatus:
            (data['reminderStatus'] as CareReminderItem['reminderStatus']) ?? 'pending',
          channel: (data['channel'] as CareReminderItem['channel']) ?? 'in_app',
          createdAt: tsToIso(data['createdAt']),
          updatedAt: tsToIso(data['updatedAt']),
        };
      })
      .sort((a, b) => a.reminderTime.localeCompare(b.reminderTime));

    const completionRows: CareCompletionItem[] = completionSnap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          taskId: String(data['taskId'] ?? ''),
          petId: String(data['petId'] ?? ''),
          ownerFirebaseUid: firebaseUid,
          completedAt: tsToIso(data['completedAt']),
          notes: (data['notes'] as string | null) ?? null,
        };
      })
      .filter((c) => (!filterPetId ? true : c.petId === filterPetId))
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt));

    const reminderByTask = new Map<string, CareReminderItem>();
    for (const r of reminderRows) {
      if (!reminderByTask.has(r.taskId)) reminderByTask.set(r.taskId, r);
    }

    const latestCompletionByTask = new Map<string, CareCompletionItem>();
    for (const c of completionRows) {
      if (!latestCompletionByTask.has(c.taskId)) latestCompletionByTask.set(c.taskId, c);
    }

    const taskMap = new Map(rawTasks.map((t) => [t.id, t]));

    const tasks: CareTaskItem[] = rawTasks.map((t) => {
      const pet = petMap.get(t.petId);
      return {
        ...t,
        petName: pet?.name ?? 'Companion',
        petCategory: pet?.category ?? 'Other Companion Animals',
        petSpecies: pet?.species ?? 'Companion',
        petPhotoUrl: pet?.primaryPhotoUrl ?? null,
        isOverdue: computeTaskOverdue(t, tz),
        reminder: reminderByTask.get(t.id) ?? null,
        latestCompletion: latestCompletionByTask.get(t.id) ?? null,
      };
    });

    const schedules: CareScheduleItem[] = allSchedules
      .filter((s) => (!filterPetId ? true : s.petId === filterPetId))
      .map((s) => {
        const pet = petMap.get(s.petId);
        return {
          ...s,
          petName: pet?.name ?? 'Companion',
          petCategory: pet?.category ?? 'Other Companion Animals',
          petSpecies: pet?.species ?? 'Companion',
        };
      })
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    const nowMs = Date.now();
    const reminders: CareReminderOverviewItem[] = reminderRows
      .filter((r) => taskMap.has(r.taskId))
      .map((r) => {
        const task = taskMap.get(r.taskId)!;
        const pet = petMap.get(task.petId);
        const remMs = new Date(r.reminderTime).getTime();
        return {
          ...r,
          taskTitle: task.title,
          taskType: task.taskType,
          scheduledDate: task.scheduledDate,
          scheduledTime: task.scheduledTime,
          timezone: task.timezone,
          taskStatus: task.status,
          petId: task.petId,
          petName: pet?.name ?? 'Companion',
          petCategory: pet?.category ?? 'Other Companion Animals',
          isOverdue:
            r.notificationEnabled &&
            r.reminderStatus === 'pending' &&
            task.status === 'pending' &&
            remMs <= nowMs,
        };
      });

    const completions: CareCompletionItem[] = completionRows.map((c) => {
      const task = taskMap.get(c.taskId);
      const pet = petMap.get(c.petId);
      return {
        ...c,
        taskTitle: task?.title ?? 'Care Task',
        taskType: task?.taskType ?? 'General Care',
        petName: pet?.name ?? 'Companion',
        petCategory: pet?.category ?? 'Other Companion Animals',
      };
    });

    const todayTasks = tasks.filter((t) => t.scheduledDate === todayDate);
    return {
      todayDate,
      timezone: tz,
      tasks,
      schedules,
      reminders,
      completions,
      summary: {
        todayCount: todayTasks.length,
        todayCompletedCount: todayTasks.filter((t) => t.status === 'completed').length,
        upcomingCount: tasks.filter(
          (t) => t.status === 'pending' && t.scheduledDate > todayDate,
        ).length,
        pendingCount: tasks.filter((t) => t.status === 'pending').length,
        completedCount: tasks.filter((t) => t.status === 'completed').length,
        overdueCount: tasks.filter((t) => t.isOverdue).length,
        activeSchedulesCount: schedules.filter((s) => s.isActive).length,
        dueRemindersCount: reminders.filter(
          (r) =>
            r.notificationEnabled &&
            r.reminderStatus === 'pending' &&
            r.taskStatus === 'pending' &&
            new Date(r.reminderTime).getTime() <= nowMs,
        ).length,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'care-planner');
  }
}

export interface CareTaskInput {
  petId: string;
  title: string;
  description?: string | null;
  taskType: string;
  scheduledDate: string;
  scheduledTime?: string | null;
  timezone?: string;
  priority?: CarePriority;
  reminderEnabled?: boolean;
  reminderDate?: string | null;
  reminderTimeOfDay?: string | null;
  reminderMinutesBefore?: number | null;
  reminderChannel?: 'in_app' | 'push' | 'email';
}

function resolveReminderUtc(input: {
  scheduledDate: string;
  scheduledTime?: string | null;
  timezone: string;
  reminderDate?: string | null;
  reminderTimeOfDay?: string | null;
  reminderMinutesBefore?: number | null;
}): Date {
  if (input.reminderDate && input.reminderTimeOfDay) {
    return zonedDateTimeToUtc(
      input.reminderDate,
      input.reminderTimeOfDay,
      input.timezone,
    );
  }
  const due = zonedDateTimeToUtc(
    input.scheduledDate,
    input.scheduledTime ?? '09:00:00',
    input.timezone,
  );
  const mins = Math.max(0, Number(input.reminderMinutesBefore ?? 30));
  return new Date(due.getTime() - mins * 60_000);
}

export async function createCareTaskFs(
  firebaseUid: string,
  input: CareTaskInput,
): Promise<void> {
  const tz = validateTimezone(input.timezone);
  const normalizedTime = normalizeTimeString(input.scheduledTime);
  const taskId = newId();

  try {
    await setDoc(doc(db, 'careTasks', taskId), {
      petId: input.petId,
      ownerFirebaseUid: firebaseUid,
      title: reqStr(input.title, 140),
      description: optStr(input.description, 1500),
      taskType: reqStr(input.taskType, 80, 'General Care'),
      scheduledDate: input.scheduledDate,
      scheduledTime: normalizedTime,
      timezone: tz.slice(0, 80),
      priority: input.priority ?? 'Medium',
      status: 'pending',
      scheduleId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.reminderEnabled) {
      const reminderAt = resolveReminderUtc({
        scheduledDate: input.scheduledDate,
        scheduledTime: normalizedTime,
        timezone: tz,
        reminderDate: input.reminderDate,
        reminderTimeOfDay: input.reminderTimeOfDay,
        reminderMinutesBefore: input.reminderMinutesBefore,
      });
      const remId = newId();
      await setDoc(doc(db, 'careReminders', remId), {
        taskId,
        ownerFirebaseUid: firebaseUid,
        reminderTime: Timestamp.fromDate(reminderAt),
        notificationEnabled: true,
        reminderStatus: 'pending',
        channel: input.reminderChannel ?? 'in_app',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `careTasks/${taskId}`);
  }
}

export async function updateCareTaskFs(
  firebaseUid: string,
  taskId: string,
  input: Partial<CareTaskInput>,
): Promise<void> {
  const taskRef = doc(db, 'careTasks', taskId);
  try {
    const existingSnap = await getDoc(taskRef);
    if (!existingSnap.exists()) {
      throw new Error('Care task not found.');
    }
    const existing = existingSnap.data() as Record<string, unknown>;
    const tz = input.timezone ? validateTimezone(input.timezone) : String(existing['timezone'] ?? 'UTC');
    const scheduledDate = input.scheduledDate ?? String(existing['scheduledDate'] ?? '');
    const scheduledTime =
      input.scheduledTime !== undefined
        ? normalizeTimeString(input.scheduledTime)
        : ((existing['scheduledTime'] as string | null) ?? null);

    await updateDoc(taskRef, {
      ...(input.petId ? { petId: input.petId } : {}),
      ...(input.title !== undefined ? { title: reqStr(input.title, 140) } : {}),
      ...(input.description !== undefined
        ? { description: optStr(input.description, 1500) }
        : {}),
      ...(input.taskType !== undefined
        ? { taskType: reqStr(input.taskType, 80, 'General Care') }
        : {}),
      ...(input.scheduledDate !== undefined ? { scheduledDate } : {}),
      ...(input.scheduledTime !== undefined ? { scheduledTime } : {}),
      timezone: tz.slice(0, 80),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      updatedAt: serverTimestamp(),
    });

    if (input.reminderEnabled !== undefined) {
      const remSnap = await getDocs(
        query(
          collection(db, 'careReminders'),
          where('ownerFirebaseUid', '==', firebaseUid),
          where('taskId', '==', taskId),
          limit(5),
        ),
      );

      if (input.reminderEnabled) {
        const reminderAt = resolveReminderUtc({
          scheduledDate,
          scheduledTime,
          timezone: tz,
          reminderDate: input.reminderDate,
          reminderTimeOfDay: input.reminderTimeOfDay,
          reminderMinutesBefore: input.reminderMinutesBefore,
        });
        const taskDone = existing['status'] === 'completed';
        if (remSnap.docs[0]) {
          await updateDoc(remSnap.docs[0].ref, {
            reminderTime: Timestamp.fromDate(reminderAt),
            notificationEnabled: true,
            reminderStatus: taskDone ? 'completed' : 'pending',
            channel: input.reminderChannel ?? remSnap.docs[0].data()['channel'] ?? 'in_app',
            updatedAt: serverTimestamp(),
          });
        } else {
          const remId = newId();
          await setDoc(doc(db, 'careReminders', remId), {
            taskId,
            ownerFirebaseUid: firebaseUid,
            reminderTime: Timestamp.fromDate(reminderAt),
            notificationEnabled: true,
            reminderStatus: taskDone ? 'completed' : 'pending',
            channel: input.reminderChannel ?? 'in_app',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (remSnap.docs[0]) {
        await updateDoc(remSnap.docs[0].ref, {
          notificationEnabled: false,
          reminderStatus: 'disabled',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `careTasks/${taskId}`);
  }
}

export async function deleteCareTaskFs(firebaseUid: string, taskId: string): Promise<void> {
  try {
    const [remSnap, compSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'careReminders'),
          where('ownerFirebaseUid', '==', firebaseUid),
          where('taskId', '==', taskId),
          limit(20),
        ),
      ),
      getDocs(
        query(
          collection(db, 'careTaskCompletions'),
          where('ownerFirebaseUid', '==', firebaseUid),
          where('taskId', '==', taskId),
          limit(20),
        ),
      ),
    ]);

    const batch = writeBatch(db);
    for (const d of remSnap.docs) batch.delete(d.ref);
    for (const d of compSnap.docs) batch.delete(d.ref);
    batch.delete(doc(db, 'careTasks', taskId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `careTasks/${taskId}`);
  }
}

export async function completeCareTaskFs(
  firebaseUid: string,
  taskId: string,
  notes?: string | null,
): Promise<void> {
  const taskRef = doc(db, 'careTasks', taskId);
  try {
    const snap = await getDoc(taskRef);
    if (!snap.exists()) return;
    const petId = String(snap.data()['petId'] ?? '');

    await updateDoc(taskRef, {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });

    const compId = newId();
    await setDoc(doc(db, 'careTaskCompletions', compId), {
      taskId,
      petId,
      ownerFirebaseUid: firebaseUid,
      completedAt: Timestamp.now(),
      notes: optStr(notes, 1500),
      createdAt: serverTimestamp(),
    });

    const remSnap = await getDocs(
      query(
        collection(db, 'careReminders'),
        where('ownerFirebaseUid', '==', firebaseUid),
        where('taskId', '==', taskId),
        limit(10),
      ),
    );
    for (const r of remSnap.docs) {
      await updateDoc(r.ref, {
        reminderStatus: 'completed',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `careTasks/${taskId}`);
  }
}

export async function reopenCareTaskAsPendingFs(
  firebaseUid: string,
  taskId: string,
): Promise<void> {
  const taskRef = doc(db, 'careTasks', taskId);
  try {
    await updateDoc(taskRef, {
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
    const remSnap = await getDocs(
      query(
        collection(db, 'careReminders'),
        where('ownerFirebaseUid', '==', firebaseUid),
        where('taskId', '==', taskId),
        limit(10),
      ),
    );
    for (const r of remSnap.docs) {
      if (r.data()['notificationEnabled']) {
        await updateDoc(r.ref, {
          reminderStatus: 'pending',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `careTasks/${taskId}`);
  }
}

export async function updateCompletionNotesFs(
  completionId: string,
  notes: string | null,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'careTaskCompletions', completionId), {
      notes: optStr(notes, 1500),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `careTaskCompletions/${completionId}`,
    );
  }
}

export interface CareScheduleInput {
  petId: string;
  title: string;
  description?: string | null;
  taskType: string;
  scheduledTime?: string | null;
  priority?: CarePriority;
  repeatFrequency: RepeatFrequency;
  repeatRule?: CareRepeatRule;
  startDate: string;
  endDate?: string | null;
  timezone?: string;
  reminderEnabled?: boolean;
  reminderMinutesBefore?: number;
}

export async function createCareScheduleFs(
  firebaseUid: string,
  input: CareScheduleInput,
): Promise<void> {
  const scheduleId = newId();
  const tz = validateTimezone(input.timezone);
  const { todayDate } = getTodayAndNowInTimezone(tz);
  const normalizedTime = normalizeTimeString(input.scheduledTime);
  const repeatRule = sanitizeRepeatRule(input.repeatFrequency, input.repeatRule);
  const reminderMins = Math.max(
    0,
    Math.min(10080, Math.floor(Number(input.reminderMinutesBefore ?? 30) || 0)),
  );

  const schedDoc: RawScheduleDoc = {
    id: scheduleId,
    petId: input.petId,
    ownerFirebaseUid: firebaseUid,
    taskType: reqStr(input.taskType, 80, 'General Care'),
    title: reqStr(input.title, 140),
    description: optStr(input.description, 1500),
    scheduledTime: normalizedTime,
    priority: input.priority ?? 'Medium',
    repeatFrequency: input.repeatFrequency,
    repeatRule,
    startDate: input.startDate,
    endDate: input.endDate ? input.endDate.trim().slice(0, 10) : null,
    timezone: tz.slice(0, 80),
    isActive: true,
    reminderEnabled: Boolean(input.reminderEnabled),
    reminderMinutesBefore: reminderMins,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'careSchedules', scheduleId), {
      petId: schedDoc.petId,
      ownerFirebaseUid: schedDoc.ownerFirebaseUid,
      taskType: schedDoc.taskType,
      title: schedDoc.title,
      description: schedDoc.description,
      scheduledTime: schedDoc.scheduledTime,
      priority: schedDoc.priority,
      repeatFrequency: schedDoc.repeatFrequency,
      repeatRule: schedDoc.repeatRule,
      startDate: schedDoc.startDate,
      endDate: schedDoc.endDate,
      timezone: schedDoc.timezone,
      isActive: schedDoc.isActive,
      reminderEnabled: schedDoc.reminderEnabled,
      reminderMinutesBefore: schedDoc.reminderMinutesBefore,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const windowEnd = addDaysToDateStr(todayDate, 45);
    await materializeScheduleWindowFs(schedDoc, schedDoc.startDate, windowEnd, new Set());
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `careSchedules/${scheduleId}`);
  }
}

export async function updateCareScheduleFs(
  firebaseUid: string,
  scheduleId: string,
  input: Partial<CareScheduleInput> & { isActive?: boolean },
): Promise<void> {
  const schedRef = doc(db, 'careSchedules', scheduleId);
  try {
    const snap = await getDoc(schedRef);
    if (!snap.exists()) return;
    const prev = snap.data() as Record<string, unknown>;

    const nextFrequency =
      input.repeatFrequency ?? (prev['repeatFrequency'] as RepeatFrequency) ?? 'daily';
    const nextRule =
      input.repeatRule !== undefined
        ? sanitizeRepeatRule(nextFrequency, input.repeatRule)
        : sanitizeRepeatRule(nextFrequency, (prev['repeatRule'] as CareRepeatRule) ?? {});
    const nextTz = input.timezone
      ? validateTimezone(input.timezone)
      : String(prev['timezone'] ?? 'UTC');
    const nextScheduledTime =
      input.scheduledTime !== undefined
        ? normalizeTimeString(input.scheduledTime)
        : ((prev['scheduledTime'] as string | null) ?? null);
    const nextIsActive =
      input.isActive !== undefined ? input.isActive : Boolean(prev['isActive']);
    const nextReminderMins =
      input.reminderMinutesBefore !== undefined
        ? Math.max(0, Math.min(10080, Math.floor(Number(input.reminderMinutesBefore) || 0)))
        : Number(prev['reminderMinutesBefore'] ?? 30);

    await updateDoc(schedRef, {
      ...(input.petId ? { petId: input.petId } : {}),
      ...(input.title !== undefined ? { title: reqStr(input.title, 140) } : {}),
      ...(input.description !== undefined
        ? { description: optStr(input.description, 1500) }
        : {}),
      ...(input.taskType !== undefined
        ? { taskType: reqStr(input.taskType, 80, 'General Care') }
        : {}),
      ...(input.scheduledTime !== undefined ? { scheduledTime: nextScheduledTime } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      repeatFrequency: nextFrequency,
      repeatRule: nextRule,
      ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
      ...(input.endDate !== undefined
        ? { endDate: input.endDate ? input.endDate.trim().slice(0, 10) : null }
        : {}),
      timezone: nextTz.slice(0, 80),
      isActive: nextIsActive,
      ...(input.reminderEnabled !== undefined ? { reminderEnabled: input.reminderEnabled } : {}),
      reminderMinutesBefore: nextReminderMins,
      updatedAt: serverTimestamp(),
    });

    const { todayDate } = getTodayAndNowInTimezone(nextTz);
    const tomorrow = addDaysToDateStr(todayDate, 1);

    const linkedTasksSnap = await getDocs(
      query(
        collection(db, 'careTasks'),
        where('ownerFirebaseUid', '==', firebaseUid),
        where('scheduleId', '==', scheduleId),
        limit(200),
      ),
    );

    const isRuleEdited =
      input.repeatFrequency !== undefined ||
      input.repeatRule !== undefined ||
      input.startDate !== undefined ||
      input.endDate !== undefined ||
      input.title !== undefined ||
      input.scheduledTime !== undefined ||
      input.priority !== undefined ||
      input.taskType !== undefined ||
      input.reminderEnabled !== undefined ||
      input.reminderMinutesBefore !== undefined;

    const existingIds = new Set<string>();
    const tasksToDelete: typeof linkedTasksSnap.docs = [];

    for (const d of linkedTasksSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const isPendingFuture =
        data['status'] === 'pending' && String(data['scheduledDate'] ?? '') >= tomorrow;
      if ((!nextIsActive || isRuleEdited) && isPendingFuture) {
        tasksToDelete.push(d);
      } else {
        existingIds.add(d.id);
      }
    }

    if (tasksToDelete.length > 0) {
      const remSnap = await getDocs(
        query(
          collection(db, 'careReminders'),
          where('ownerFirebaseUid', '==', firebaseUid),
          limit(200),
        ),
      );
      const deletingIds = new Set(tasksToDelete.map((d) => d.id));
      const batch = writeBatch(db);
      for (const r of remSnap.docs) {
        if (deletingIds.has(String(r.data()['taskId'] ?? ''))) {
          batch.delete(r.ref);
        }
      }
      for (const t of tasksToDelete) {
        batch.delete(t.ref);
      }
      await batch.commit();
    }

    if (nextIsActive) {
      const updatedSnap = await getDoc(schedRef);
      const u = updatedSnap.data() as Record<string, unknown>;
      await materializeScheduleWindowFs(
        {
          id: scheduleId,
          petId: String(u['petId'] ?? ''),
          ownerFirebaseUid: firebaseUid,
          taskType: String(u['taskType'] ?? 'General Care'),
          title: String(u['title'] ?? ''),
          description: (u['description'] as string | null) ?? null,
          scheduledTime: (u['scheduledTime'] as string | null) ?? null,
          priority: (u['priority'] as CarePriority) ?? 'Medium',
          repeatFrequency: (u['repeatFrequency'] as RepeatFrequency) ?? 'daily',
          repeatRule: (u['repeatRule'] as CareRepeatRule) ?? {},
          startDate: String(u['startDate'] ?? todayDate),
          endDate: (u['endDate'] as string | null) ?? null,
          timezone: String(u['timezone'] ?? nextTz),
          isActive: true,
          reminderEnabled: Boolean(u['reminderEnabled']),
          reminderMinutesBefore: Number(u['reminderMinutesBefore'] ?? 30),
          createdAt: tsToIso(u['createdAt']),
          updatedAt: tsToIso(u['updatedAt']),
        },
        todayDate,
        addDaysToDateStr(todayDate, 45),
        existingIds,
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `careSchedules/${scheduleId}`);
  }
}

export async function deleteCareScheduleFs(
  firebaseUid: string,
  scheduleId: string,
): Promise<void> {
  try {
    const [linkedTasksSnap, remSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'careTasks'),
          where('ownerFirebaseUid', '==', firebaseUid),
          where('scheduleId', '==', scheduleId),
          limit(200),
        ),
      ),
      getDocs(
        query(
          collection(db, 'careReminders'),
          where('ownerFirebaseUid', '==', firebaseUid),
          limit(200),
        ),
      ),
    ]);

    const pendingTaskIds = new Set(
      linkedTasksSnap.docs
        .filter((d) => d.data()['status'] === 'pending')
        .map((d) => d.id),
    );

    const batch = writeBatch(db);
    for (const r of remSnap.docs) {
      if (pendingTaskIds.has(String(r.data()['taskId'] ?? ''))) {
        batch.delete(r.ref);
      }
    }
    for (const t of linkedTasksSnap.docs) {
      if (t.data()['status'] === 'pending') {
        batch.delete(t.ref);
      }
    }
    batch.delete(doc(db, 'careSchedules', scheduleId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `careSchedules/${scheduleId}`);
  }
}

export async function updateCareReminderFs(
  reminderId: string,
  updates: {
    notificationEnabled?: boolean;
    reminderStatus?: 'pending' | 'dismissed' | 'disabled';
    reminderDate?: string;
    reminderTimeOfDay?: string;
    timezone?: string;
  },
): Promise<void> {
  const remRef = doc(db, 'careReminders', reminderId);
  try {
    const patch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.notificationEnabled !== undefined) {
      patch['notificationEnabled'] = updates.notificationEnabled;
    }
    if (updates.reminderStatus !== undefined) {
      patch['reminderStatus'] = updates.reminderStatus;
    }
    if (updates.reminderDate && updates.reminderTimeOfDay) {
      const utc = zonedDateTimeToUtc(
        updates.reminderDate,
        updates.reminderTimeOfDay,
        validateTimezone(updates.timezone),
      );
      patch['reminderTime'] = Timestamp.fromDate(utc);
    }
    await updateDoc(remRef, patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `careReminders/${reminderId}`);
  }
}
