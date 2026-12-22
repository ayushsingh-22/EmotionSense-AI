import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence,
  getIdToken, sendEmailVerification, type Auth, type User,
} from 'firebase/auth';

let instance: Auth | undefined;
export const unavailable = 'Service unavailable. Please try again.';

export function browserAuth(): Auth {
  if (instance) return instance;
  const options = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  };
  const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
  if (typeof window === 'undefined' || !options.apiKey || !options.authDomain || !options.projectId || !options.appId) {
    throw new Error(unavailable);
  }
  if (emulator) {
    if (process.env.NODE_ENV === 'production' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(emulator) ||
        !['localhost', '127.0.0.1'].includes(window.location.hostname) || !options.projectId.startsWith('demo-')) {
      throw new Error(unavailable);
    }
  } else if (options.projectId.startsWith('demo-') || process.env.NODE_ENV === 'test') {
    throw new Error(unavailable);
  }
  const auth = initializeAuth(initializeApp(options), {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  });
  if (emulator) connectAuthEmulator(auth, emulator, { disableWarnings: true });
  instance = auth;
  return auth;
}

export function errorCode(error: unknown): string {
  return (error as { code?: string })?.code ?? '';
}
export function authMessage(error: unknown, fallback = unavailable) {
  switch (errorCode(error)) {
    case 'auth/network-request-failed':
    case 'auth/internal-error':
    case 'auth/timeout': return unavailable;
    case 'auth/too-many-requests': return 'Please wait a moment and try again.';
    case 'auth/invalid-credential':
    case 'auth/user-disabled':
    case 'auth/invalid-email':
    case 'auth/wrong-password':
    case 'auth/user-not-found': return 'Invalid email or password.';
    default: return fallback;
  }
}

export async function currentIdToken() {
  const auth = browserAuth();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user?.emailVerified) return null;
  try {
    const token = await getIdToken(user);
    return auth.currentUser === user ? token : null;
  } catch (error) {
    if (['auth/user-token-expired', 'auth/invalid-user-token', 'auth/user-disabled', 'auth/user-not-found'].includes(errorCode(error))) return null;
    throw new Error(unavailable);
  }
}

// Only a deadline is stored. Firebase owns all persistent identity information.
const cooldownKey = 'mindhaven-verification-cooldown';
let deadline = 0;
export function resendDeadline() {
  try { return Math.max(deadline, Number(sessionStorage.getItem(cooldownKey)) || 0); }
  catch { return deadline; }
}
export async function sendVerification(user: User | null, initial = false) {
  if (!initial && Date.now() < resendDeadline()) return;
  deadline = Date.now() + 60_000;
  try { sessionStorage.setItem(cooldownKey, String(deadline)); } catch { /* memory fallback */ }
  if (user && !user.emailVerified) await sendEmailVerification(user);
}
