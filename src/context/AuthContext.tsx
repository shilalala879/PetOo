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
import { auth, extractErrorMessage, logOut } from '../lib/firebase';
import { getFirestoreUserProfile, syncFirestoreUser } from '../lib/firestore-service';
import type { AuthMeResponse, UserRole } from '../types/petoo';

export interface SyncProfilePayload {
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

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: AuthMeResponse | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  setPendingOnboardingPayload: (payload: SyncProfilePayload | null) => void;
  refreshProfile: () => Promise<AuthMeResponse | null>;
  syncProfileWithBackend: (payload?: SyncProfilePayload) => Promise<AuthMeResponse | null>;
  reloadFirebaseUser: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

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
      return '/dashboard/owner';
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<AuthMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingOnboardingRef = useRef<SyncProfilePayload | null>(null);

  const setPendingOnboardingPayload = useCallback((payload: SyncProfilePayload | null) => {
    pendingOnboardingRef.current = payload;
  }, []);

  const fetchFirestoreProfile = useCallback(
    async (user: FirebaseUser): Promise<AuthMeResponse | null> => {
      try {
        const pendingPayload = pendingOnboardingRef.current;
        if (pendingPayload) {
          pendingOnboardingRef.current = null;
        }
        const data = pendingPayload
          ? await syncFirestoreUser(user, pendingPayload)
          : await getFirestoreUserProfile(user);
        setProfile(data);
        setError(null);
        return data;
      } catch (err) {
        const msg = extractErrorMessage(err, 'Unable to load user profile from Firestore.');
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
        setLoading(false);
        return;
      }

      setLoading(true);
      await fetchFirestoreProfile(user);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [fetchFirestoreProfile]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return null;
    return fetchFirestoreProfile(auth.currentUser);
  }, [fetchFirestoreProfile]);

  const syncProfileWithBackend = useCallback(async (payload?: SyncProfilePayload) => {
    setSyncing(true);
    setError(null);
    pendingOnboardingRef.current = null;
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) {
        throw new Error('You must be signed in to complete this action.');
      }
      const data = await syncFirestoreUser(user, payload);
      setProfile(data);
      return data;
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to save user profile.');
      setError(msg);
      throw new Error(msg);
    } finally {
      setSyncing(false);
    }
  }, []);

  const reloadFirebaseUser = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    const refreshedUser = auth.currentUser;
    setFirebaseUser(refreshedUser);
    if (refreshedUser?.emailVerified) {
      await syncProfileWithBackend({});
      return true;
    }
    return false;
  }, [syncProfileWithBackend]);

  const signOutUser = useCallback(async () => {
    pendingOnboardingRef.current = null;
    await logOut();
    setFirebaseUser(null);
    setProfile(null);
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
        setPendingOnboardingPayload,
        refreshProfile,
        syncProfileWithBackend,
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
