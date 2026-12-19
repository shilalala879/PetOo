import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type UserCredential,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
// getAuth() automatically configures indexedDBLocalPersistence + browserLocalPersistence
// and browserPopupRedirectResolver synchronously without top-level setPersistence races.
export const auth = getAuth(app);

// Always bind to the provisioned named Firestore database from firebase-applet-config.json
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error:', serialized);
  throw new Error(serialized);
}

export function extractErrorMessage(err: unknown, fallback = 'Operation failed.'): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed && typeof parsed.error === 'string' && parsed.error) {
      return parsed.error;
    }
  } catch {
    // Not a JSON-serialized FirestoreErrorInfo
  }
  return err.message || fallback;
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration. The Firestore client is offline.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Guard against Firebase Auth 13.5.0 PopupOperation internal assertion race
// when an authEvent async handler resolves/rejects after popup timeout cleanup.
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const message =
      typeof event.reason === 'object' && event.reason !== null && 'message' in event.reason
        ? String((event.reason as { message: unknown }).message)
        : String(event.reason ?? '');
    if (message.includes('Pending promise was never set')) {
      event.preventDefault();
      console.warn('Recovered from Firebase Auth popup lifecycle race condition.');
    }
  });
}

let activeGoogleSignIn: Promise<UserCredential> | null = null;

export async function signInWithGoogle(): Promise<UserCredential> {
  if (activeGoogleSignIn) {
    return activeGoogleSignIn;
  }

  activeGoogleSignIn = (async () => {
    await auth.authStateReady();
    return signInWithPopup(auth, googleAuthProvider);
  })();

  try {
    return await activeGoogleSignIn;
  } finally {
    activeGoogleSignIn = null;
  }
}

export async function registerWithEmail(email: string, password: string, fullName: string) {
  await auth.authStateReady();
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  if (fullName.trim()) {
    await updateProfile(credential.user, { displayName: fullName.trim() });
  }
  try {
    await sendEmailVerification(credential.user, {
      url: `${window.location.origin}/login`,
      handleCodeInApp: false,
    });
  } catch (verifyErr) {
    // Do not abort account creation or backend profile sync if the initial
    // verification email is rate-limited or rejected; the user can resend on /verify-email.
    console.warn('Initial verification email could not be sent:', verifyErr);
  }
  return credential;
}

export async function loginWithEmail(email: string, password: string) {
  await auth.authStateReady();
  return signInWithEmailAndPassword(auth, email, password);
}

export async function resendVerificationEmail() {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('No active user session found.');
  }
  await sendEmailVerification(current, {
    url: `${window.location.origin}/login`,
    handleCodeInApp: false,
  });
}

export async function requestPasswordReset(email: string) {
  await sendPasswordResetEmail(auth, email, {
    url: `${window.location.origin}/login`,
    handleCodeInApp: false,
  });
}

export async function verifyResetCode(oobCode: string) {
  return verifyPasswordResetCode(auth, oobCode);
}

export async function completePasswordReset(oobCode: string, newPassword: string) {
  return confirmPasswordReset(auth, oobCode, newPassword);
}

export async function completeEmailVerification(oobCode: string) {
  return applyActionCode(auth, oobCode);
}

export async function logOut() {
  return signOut(auth);
}

function resolveApiUrl(input: string): string {
  if (!input.startsWith('/')) return input;
  const rawBase =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  const base = rawBase?.trim().replace(/\/+$/, '') || '';
  return base ? `${base}${input}` : input;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to complete this action.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(resolveApiUrl(input), { ...init, headers });
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  const rawMessage = error instanceof Error ? error.message : '';
  if (rawMessage.includes('Pending promise was never set')) {
    return 'Google sign-in timed out or was interrupted. Please click Continue with Google once to try again.';
  }

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists. Please sign in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in window was closed before completing. Please try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'This preview domain is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console for this project. Enable Email/Password under Authentication → Sign-in method, or use Continue with Google.';
    case 'auth/expired-action-code':
      return 'This verification or reset link has expired. Please request a new one.';
    case 'auth/invalid-action-code':
      return 'This verification or reset link is invalid or has already been used.';
    default:
      return rawMessage || 'Authentication failed. Please try again.';
  }
}
