'use client';

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { createUserWithEmailAndPassword, onIdTokenChanged, signInWithEmailAndPassword, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { browserAuth, authMessage, errorCode, sendVerification, unavailable } from '@/lib/firebaseClient';
import { googleLogin, googleOnly } from '@/lib/googleAuth';
import { accountAction, confirmIdentity } from '@/lib/accountAuth';
import { api, backendLoginRequiredEvent } from '@/lib/api';
import { recommendations } from '@/lib/recommendations';
import { clearSuggestions, readSuggestions, observeUnauthorized, restorePresentation } from '@/lib/suggestionCache';
import { demoUser, exitDemo, inDemo } from '@/lib/demoSession';
import type { UserProfile } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

type AuthUser = { id: string; email: string | null; name?: string | null };
type Result = Promise<{ error?: string }>;
type Status = 'loading' | 'signedOut' | 'unverified' | 'incomplete' | 'unavailable' | 'ready';
interface AuthContextType {
  demo: boolean;
  googleOnly: boolean;
  signInGoogle: () => Result;
  user: AuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  status: Status;
  signIn: (email: string, password: string) => Result;
  signUp: (email: string, password: string, fullName: string, isAdult: boolean) => Result;
  completeProfile: (name: string, isAdult: boolean) => Result;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  deleteAccount: (password: string) => Result;
  deleteAllData: (password: string) => Result;
}

const subscribeStatic = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const demo = useSyncExternalStore(subscribeStatic, inDemo, serverSnapshot);
  const [status, setStatus] = useState<Status>('loading');
  const [account, setAccount] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const user = demo ? demoUser : account;
  const generation = useRef(0);
  const current = useRef<User | null>(null);
  const draft = useRef<{ uid: string; name: string; isAdult: boolean } | null>(null);
  const { toast } = useToast();
  const pathname = usePathname();
  const previousPath = useRef(pathname);
  useEffect(observeUnauthorized, []);
  useEffect(() => {
    if (previousPath.current === '/suggestions' && pathname === '/') clearSuggestions();
    previousPath.current = pathname;
  }, [pathname]);

  function reset() {
    generation.current++;
    current.current = null;
    setAccount(null);
    setProfile(null);
    clearSuggestions();
    setStatus('signedOut');
  }

  async function resolveIdentity(identity: User | null, details?: { name: string; isAdult: boolean }) {
    if (!identity) return reset();
    if (current.current && current.current !== identity) reset();
    current.current = identity;
    const version = ++generation.current;
    const active = () => version === generation.current && browserAuth().currentUser === identity;
    if (!identity.emailVerified) {
      setStatus('unverified');
      return;
    }
    setStatus('loading');
    try {
      const pending = details ?? (draft.current?.uid === identity.uid ? draft.current : null);
      const response = pending
        ? await api.post('/api/auth/bootstrap', { name: pending.name, isAdult: pending.isAdult })
        : await api.get('/api/auth/me');
      if (!active()) return;
      const row = response.data.user;
      if (!row?.id) throw Error(unavailable);
      draft.current = null;
      await restorePresentation(async () => (await recommendations.recent(10)).data);
      if (!active()) return;
      setAccount({ id: row.id, email: identity.email, name: row.fullName });
      setStatus('ready');
    } catch (err) {
      if (!active()) return;
      const response = (err as { response?: { status?: number; data?: { code?: string } } }).response;
      if (response?.data?.code === 'PROFILE_REQUIRED') {
        setStatus('incomplete');
        return 'Unable to complete your profile. Please try again.';
      }
      if (response?.status === 401) reset();
      else setStatus('unavailable');
    }
  }

  useEffect(() => {
    try {
      sessionStorage.removeItem('mindhaven-suggestions');
      sessionStorage.removeItem('mindhaven-demo-suggestions');
    } catch { /* storage disabled */ }
    if (demo) { readSuggestions(); return; }
    try {
      const auth = browserAuth();
      const invalid = () => {
        reset();
        void firebaseSignOut(auth).catch(() => setStatus('unavailable'));
      };
      window.addEventListener(backendLoginRequiredEvent, invalid);
      const unsubscribe = onIdTokenChanged(auth, identity => {
        if (identity && identity === current.current) return;
        void resolveIdentity(identity);
      });
      return () => {
        generation.current++;
        current.current = null;
        unsubscribe();
        window.removeEventListener(backendLoginRequiredEvent, invalid);
      };
    } catch { setStatus('unavailable'); }
  }, [demo]);

  useEffect(() => {
    let active = true;
    if (user) void api.get('/api/profile').then(({ data }) => {
      if (active) setProfile(data);
    }).catch(() => {});
    return () => { active = false; };
  }, [user?.id]);

  async function signInGoogle() {
    try {
      const { user: identity } = await googleLogin(browserAuth());
      if (!identity.emailVerified) {
        await firebaseSignOut(browserAuth());
        return { error: 'Please choose a verified Google account.' };
      }
      // onIdTokenChanged owns the single /me lookup and profile gate.
      return {};
    } catch (error) {
      switch (errorCode(error)) {
        case 'auth/popup-closed-by-user':
        case 'auth/cancelled-popup-request': return {};
        case 'auth/popup-blocked': return { error: 'Allow pop-ups for this site and try again.' };
        case 'auth/account-exists-with-different-credential':
          return { error: 'Please use your original sign-in method.' };
        default: return { error: unavailable };
      }
    }
  }

  async function signIn(email: string, password: string) {
    try {
      clearSuggestions();
      const { user: identity } = await signInWithEmailAndPassword(browserAuth(), email.trim(), password);
      if (!identity.emailVerified) return { error: 'EmailNotVerified' };
      return {};
    } catch (error) { return { error: authMessage(error) }; }
  }

  async function signUp(email: string, password: string, fullName: string, isAdult: boolean) {
    if (!isAdult || !fullName.trim()) return { error: 'Please complete your profile.' };
    try {
      const { user: identity } = await createUserWithEmailAndPassword(browserAuth(), email.trim(), password);
      draft.current = { uid: identity.uid, name: fullName.trim(), isAdult };
      await sendVerification(identity, true);
      return {};
    } catch (error) {
      if (errorCode(error) === 'auth/email-already-in-use') {
        await sendVerification(null, true);
        return {};
      }
      return { error: authMessage(error) };
    }
  }

  async function completeProfile(name: string, isAdult: boolean) {
    const identity = browserAuth().currentUser;
    if (!identity?.emailVerified) return { error: 'Please log in to continue.' };
    const error = await resolveIdentity(identity, { name: name.trim(), isAdult });
    return { error: error || undefined };
  }

  async function signOut() {
    if (demo) return exitDemo();
    draft.current = null;
    reset();
    try {
      await firebaseSignOut(browserAuth());
      toast({ title: 'Signed out', description: 'You have been successfully signed out.' });
    } catch {
      toast({ title: 'Error', description: 'Failed to sign out. Please try again.', variant: 'destructive' });
    }
  }

  async function updateProfile(updates: Partial<UserProfile>) {
    if (!user || !profile) throw new Error('Profile unavailable');
    const version = generation.current;
    const { data } = await api.patch('/api/profile', updates);
    if (version !== generation.current) return;
    setProfile(data);
    toast({ title: 'Profile updated', description: 'Your name has been saved.' });
  }

  async function deleteAccount(password: string) {
    if (demo) { exitDemo(); return {}; }
    try {
      const identity = await confirmIdentity(password);
      const { pending } = await accountAction('account', identity);
      draft.current = null;
      reset();
      await firebaseSignOut(browserAuth()).catch(() => {});
      toast(pending
        ? { title: 'Data deleted', description: 'Your data has been removed. We?ll finish deleting your sign-in account automatically.' }
        : { title: 'Account deleted', description: 'Your account and all its data have been permanently deleted.' });
      return {};
    } catch (error) { return { error: authMessage(error) }; }
  }

  return <AuthContext.Provider value={{
    user, demo, profile, status, loading: !demo && status === 'loading',
    googleOnly: !!account && !!current.current && googleOnly(current.current),
    signInGoogle, signIn, signUp, completeProfile, signOut, updateProfile, deleteAccount, deleteAllData: deleteAccount,
  }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  // A streamed route may hydrate after the provider has already resolved auth.
  // Match its server snapshot until this particular consumer has hydrated.
  const hydrated = useSyncExternalStore(subscribeStatic, clientSnapshot, serverSnapshot);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  if (!hydrated) return { ...context, user: null, profile: null, demo: false, loading: true, status: 'loading' };
  return context;
}
