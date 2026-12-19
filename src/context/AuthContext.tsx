import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, extractErrorMessage, logOut } from '../lib/firebase';
import { getFirestoreUserProfile, syncFirestoreUser } from '../lib/firestore-service';
import type { AuthMeResponse, UserRole } from '../types/petoo';

export type PublicRegistrationRole = 'pet_owner' | 'veterinarian' | 'business_owner';

export interface SyncProfilePayload {
  fullName?: string;
  requestedRole?: PublicRegistrationRole;
  mode?: 'register' | 'login';
  emailHint?: string;
  phone?: string;
  qualification?: string;
  yearsExperience?: number;
  clinicName?: string;
  clinicAddress?: string;
  licenseNumber?: string;
  specialization?: string;
  businessName?: string;
  businessType?: string;
  city?: string;
}

export interface RoleConflictInfo {
  existingRole: UserRole;
  requestedRole: PublicRegistrationRole;
  message: string;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: AuthMeResponse | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  needsRoleSelection: boolean;
  roleConflict: RoleConflictInfo | null;
  setPendingOnboardingPayload: (payload: SyncProfilePayload | null) => void;
  clearRoleConflict: () => void;
  refreshProfile: () => Promise<AuthMeResponse | null>;
  syncProfileWithBackend: (payload?: SyncProfilePayload) => Promise<AuthMeResponse | null>;
  completeRoleSelection: (payload: SyncProfilePayload) => Promise<AuthMeResponse | null>;
  switchActiveRole: (targetRole: UserRole) => Promise<AuthMeResponse | null>;
  reloadFirebaseUser: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const PENDING_REGISTRATION_STORAGE_KEY = 'petoo_pending_registration_v1';
const PENDING_REGISTRATION_MAX_AGE_MS = 30 * 60 * 1000;

interface StoredPendingRegistration {
  savedAt: number;
  payload: SyncProfilePayload;
}

function writePendingRegistration(payload: SyncProfilePayload | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!payload) {
      window.sessionStorage.removeItem(PENDING_REGISTRATION_STORAGE_KEY);
      return;
    }
    const record: StoredPendingRegistration = {
      savedAt: Date.now(),
      payload,
    };
    window.sessionStorage.setItem(PENDING_REGISTRATION_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage unavailability
  }
}

function readPendingRegistration(currentEmail?: string | null): SyncProfilePayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_REGISTRATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPendingRegistration;
    if (!parsed?.payload || typeof parsed.savedAt !== 'number') {
      window.sessionStorage.removeItem(PENDING_REGISTRATION_STORAGE_KEY);
      return null;
    }
    if (Date.now() - parsed.savedAt > PENDING_REGISTRATION_MAX_AGE_MS) {
      window.sessionStorage.removeItem(PENDING_REGISTRATION_STORAGE_KEY);
      return null;
    }
    const hint = parsed.payload.emailHint?.trim().toLowerCase();
    const activeEmail = currentEmail?.trim().toLowerCase();
    if (hint && activeEmail && hint !== activeEmail) {
      window.sessionStorage.removeItem(PENDING_REGISTRATION_STORAGE_KEY);
      return null;
    }
    return parsed.payload;
  } catch {
    return null;
  }
}

export function getRoleDashboardPath(role: UserRole): string {
  switch (role) {
    case 'pet_owner':
      return '/dashboard/owner';
    case 'veterinarian':
      return '/dashboard/vet';
    case 'business_owner':
      return '/dashboard/business';
    case 'admin':
      return '/dashboard/admin';
    default:
      return '/login';
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'pet_owner':
      return 'Pet Owner';
    case 'veterinarian':
      return 'Veterinarian';
    case 'business_owner':
      return 'Pet-Care Business';
    case 'admin':
      return 'Administrator';
  }
}

interface SyncCallResult {
  profile: AuthMeResponse | null;
  needsRoleSelection: boolean;
  roleConflict: RoleConflictInfo | null;
  errorMessage: string | null;
}

async function performAuthoritativeSync(
  user: FirebaseUser,
  payload?: SyncProfilePayload | null,
): Promise<SyncCallResult> {
  if (payload?.requestedRole) {
    const normalizedYears =
      typeof payload.yearsExperience === 'number' && Number.isFinite(payload.yearsExperience)
        ? Math.max(0, Math.min(80, Math.round(payload.yearsExperience)))
        : undefined;

    const syncRes = await authFetch('/api/auth/sync', {
      method: 'POST',
      body: JSON.stringify({
        fullName: payload.fullName || user.displayName || undefined,
        requestedRole: payload.requestedRole,
        mode: payload.mode ?? 'register',
        phone: payload.phone,
        qualification: payload.qualification,
        yearsExperience: normalizedYears,
        clinicName: payload.clinicName,
        clinicAddress: payload.clinicAddress,
        licenseNumber: payload.licenseNumber,
        specialization: payload.specialization,
        businessName: payload.businessName,
        businessType: payload.businessType,
        city: payload.city,
      }),
    });

    const body = (await syncRes.json().catch(() => ({}))) as Partial<AuthMeResponse> & {
      error?: string;
      code?: string;
      existingRole?: UserRole;
      requestedRole?: PublicRegistrationRole;
    };

    if (syncRes.ok && body.user) {
      writePendingRegistration(null);

      // Best-effort Firestore mirror (never authoritative for role/auth)
      void syncFirestoreUser(user, payload).catch((err) => {
        console.warn('Non-blocking Firestore mirror notice:', err);
      });

      if (
        payload.requestedRole === 'veterinarian' &&
        payload.clinicName &&
        payload.licenseNumber &&
        payload.specialization
      ) {
        try {
          await authFetch('/api/vet/onboarding', {
            method: 'PUT',
            body: JSON.stringify({
              fullName: payload.fullName || user.displayName || body.user.fullName || 'Veterinarian',
              email: user.email || undefined,
              phone: payload.phone ?? null,
              qualification: payload.qualification ?? null,
              specialization: payload.specialization,
              yearsExperience: normalizedYears ?? 0,
              licenseNumber: payload.licenseNumber,
              clinicName: payload.clinicName,
              clinicAddress: payload.clinicAddress ?? null,
              city: payload.city ?? null,
            }),
          });
        } catch {
          // Onboarding details can still be refined inside My Profile
        }
      }

      return {
        profile: body as AuthMeResponse,
        needsRoleSelection: false,
        roleConflict: null,
        errorMessage: null,
      };
    }

    if (syncRes.status === 409 && body.code === 'ROLE_CONFLICT_EXISTING_ACCOUNT' && body.existingRole) {
      writePendingRegistration(null);
      const conflict: RoleConflictInfo = {
        existingRole: body.existingRole,
        requestedRole: body.requestedRole ?? payload.requestedRole,
        message:
          body.error ||
          `An account with this email already exists as a ${getRoleLabel(body.existingRole)}.`,
      };

      const meRes = await authFetch('/api/auth/me');
      const existingProfile = meRes.ok
        ? ((await meRes.json().catch(() => null)) as AuthMeResponse | null)
        : null;

      return {
        profile: existingProfile,
        needsRoleSelection: false,
        roleConflict: conflict,
        errorMessage: conflict.message,
      };
    }

    if (syncRes.status === 400 || syncRes.status === 403) {
      writePendingRegistration(null);
    }

    return {
      profile: null,
      needsRoleSelection: false,
      roleConflict: null,
      errorMessage: body.error || `Account registration sync failed (${syncRes.status}).`,
    };
  }

  // Standard login / session check: read authoritative PostgreSQL profile without creating pet_owner fallback
  const meRes = await authFetch('/api/auth/me');
  const meBody = (await meRes.json().catch(() => ({}))) as Partial<AuthMeResponse> & {
    error?: string;
    code?: string;
    needsRegistration?: boolean;
  };

  if (meRes.ok && meBody.user) {
    writePendingRegistration(null);
    void getFirestoreUserProfile(user).catch(() => null);
    return {
      profile: meBody as AuthMeResponse,
      needsRoleSelection: false,
      roleConflict: null,
      errorMessage: null,
    };
  }

  if (meRes.status === 404 && (meBody.code === 'PROFILE_NOT_FOUND' || meBody.needsRegistration)) {
    return {
      profile: null,
      needsRoleSelection: true,
      roleConflict: null,
      errorMessage: null,
    };
  }

  if (meRes.status === 404 && !meBody.error) {
    return {
      profile: null,
      needsRoleSelection: false,
      roleConflict: null,
      errorMessage:
        'Backend API endpoint /api/auth/me was not found (404). Make sure the Express backend is running and /api/* is proxied (or set VITE_API_BASE_URL for split hosting).',
    };
  }

  return {
    profile: null,
    needsRoleSelection: false,
    roleConflict: null,
    errorMessage: meBody.error || `Unable to load user profile (${meRes.status}).`,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<AuthMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsRoleSelection, setNeedsRoleSelection] = useState(false);
  const [roleConflict, setRoleConflict] = useState<RoleConflictInfo | null>(null);
  const pendingOnboardingRef = useRef<SyncProfilePayload | null>(null);

  const setPendingOnboardingPayload = useCallback((payload: SyncProfilePayload | null) => {
    pendingOnboardingRef.current = payload;
    writePendingRegistration(payload);
    if (payload) {
      setRoleConflict(null);
      setNeedsRoleSelection(false);
    }
  }, []);

  const clearRoleConflict = useCallback(() => {
    setRoleConflict(null);
    setError(null);
  }, []);

  const fetchAuthoritativeProfile = useCallback(
    async (user: FirebaseUser, explicitPayload?: SyncProfilePayload): Promise<AuthMeResponse | null> => {
      try {
        const pendingPayload =
          explicitPayload ?? pendingOnboardingRef.current ?? readPendingRegistration(user.email);
        if (pendingPayload) {
          pendingOnboardingRef.current = null;
        }

        const result = await performAuthoritativeSync(user, pendingPayload);
        setProfile(result.profile);
        setNeedsRoleSelection(result.needsRoleSelection);
        setRoleConflict(result.roleConflict);
        setError(result.errorMessage);
        return result.profile;
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load user profile from database.');
        setProfile(null);
        setError(msg);
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setError(null);
        setNeedsRoleSelection(false);
        setRoleConflict(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      await fetchAuthoritativeProfile(user);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [fetchAuthoritativeProfile]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return null;
    return fetchAuthoritativeProfile(auth.currentUser);
  }, [fetchAuthoritativeProfile]);

  const syncProfileWithBackend = useCallback(
    async (payload?: SyncProfilePayload) => {
      setSyncing(true);
      setError(null);
      try {
        await auth.authStateReady();
        const user = auth.currentUser;
        if (!user) {
          throw new Error('You must be signed in to complete this action.');
        }

        const effectivePayload =
          payload && payload.requestedRole
            ? payload
            : pendingOnboardingRef.current ?? readPendingRegistration(user.email) ?? undefined;
        pendingOnboardingRef.current = null;

        const result = await performAuthoritativeSync(user, effectivePayload);
        setProfile(result.profile);
        setNeedsRoleSelection(result.needsRoleSelection);
        setRoleConflict(result.roleConflict);
        setError(result.errorMessage);
        if (result.errorMessage) {
          throw new Error(result.errorMessage);
        }
        return result.profile;
      } catch (err) {
        const msg = extractErrorMessage(err, 'Failed to save user profile.');
        setError(msg);
        throw new Error(msg);
      } finally {
        setSyncing(false);
      }
    },
    [],
  );

  const completeRoleSelection = useCallback(
    async (payload: SyncProfilePayload) => {
      if (!payload.requestedRole) {
        throw new Error('Please choose an account role to continue.');
      }
      return syncProfileWithBackend({ ...payload, mode: 'register' });
    },
    [syncProfileWithBackend],
  );

  const switchActiveRole = useCallback(
    async (targetRole: UserRole): Promise<AuthMeResponse | null> => {
      setSyncing(true);
      setError(null);
      try {
        const res = await authFetch('/api/auth/switch-role', {
          method: 'POST',
          body: JSON.stringify({ role: targetRole }),
        });
        const body = (await res.json().catch(() => ({}))) as Partial<AuthMeResponse> & {
          error?: string;
        };
        if (!res.ok || !body.user) {
          throw new Error(body.error || `Unable to switch workspace (${res.status}).`);
        }
        const updatedProfile = body as AuthMeResponse;
        setProfile(updatedProfile);
        return updatedProfile;
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to switch workspace role.');
        setError(msg);
        throw new Error(msg);
      } finally {
        setSyncing(false);
      }
    },
    [],
  );

  const reloadFirebaseUser = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    const refreshedUser = auth.currentUser;
    setFirebaseUser(refreshedUser);
    if (refreshedUser?.emailVerified) {
      await fetchAuthoritativeProfile(refreshedUser);
      return true;
    }
    return false;
  }, [fetchAuthoritativeProfile]);

  const signOutUser = useCallback(async () => {
    pendingOnboardingRef.current = null;
    writePendingRegistration(null);
    await logOut();
    setFirebaseUser(null);
    setProfile(null);
    setNeedsRoleSelection(false);
    setRoleConflict(null);
    setError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        syncing,
        error,
        needsRoleSelection,
        roleConflict,
        setPendingOnboardingPayload,
        clearRoleConflict,
        refreshProfile,
        syncProfileWithBackend,
        completeRoleSelection,
        switchActiveRole,
        reloadFirebaseUser,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
