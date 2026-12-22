'use client';

import { recommendations } from '@/lib/recommendations';
import { clearSuggestions, readSuggestions, observeUnauthorized, restorePresentation } from '@/lib/suggestionCache';
import { usePathname } from 'next/navigation';
import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { useSession, signIn as nextAuthSignIn, signOut as nextAuthSignOut } from 'next-auth/react';
import { demoUser, exitDemo, inDemo } from '@/lib/demoSession';
import type { UserProfile } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { api, backendLoginRequiredEvent, clearBackendToken, isRecoverableApiError, LoginRequiredError } from '@/lib/api';
import { registerErrorMessage } from '@/lib/registerContract';

interface AuthUser {
  id: string;
  email: string | null;
  name?: string | null;
}

interface AuthContextType {
  demo: boolean;
  user: AuthUser | null;
  session: ReturnType<typeof useSession>['data'];
  profile: UserProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string, fullName: string, isAdult: boolean) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  deleteAccount: (password: string) => Promise<{ error?: string }>;
  deleteAllData: (password: string) => Promise<{ error?: string }>;
}

const subscribeDemo = () => () => {};
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loginRequired, setLoginRequired] = useState(false);
  const { toast } = useToast();

  const demo = React.useSyncExternalStore(subscribeDemo, inDemo, () => false);
  const [restored, setRestored] = useState(false);
  const loading = !demo && (status === 'loading' || (status === 'authenticated' && !restored));
  useEffect(observeUnauthorized, []);
  // Stable reference: only recompute when the underlying id/email/name
  // actually change, not on every re-render — otherwise anything depending on
  // `user` by reference (e.g. ChatContext's session-init effect) re-fires on
  // every unrelated re-render, since session?.user is a fresh object each time.
  const pathname = usePathname();
  const previousPath = React.useRef(pathname);
  useEffect(() => {
    if (previousPath.current === '/suggestions' && pathname === '/') clearSuggestions();
    previousPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    try {
      sessionStorage.removeItem('mindhaven-suggestions');
      sessionStorage.removeItem('mindhaven-demo-suggestions');
    } catch { /* disabled */ }
    if (demo) readSuggestions();
    else if (status === 'unauthenticated') clearSuggestions();
    else if (status === 'authenticated') {
      void restorePresentation(async () => (await recommendations.recent(10)).data).finally(() => setRestored(true));
    }
  }, [demo, status]);

  const sessionUserId = session?.user?.id;
  const sessionUserEmail = session?.user?.email ?? null;
  const sessionUserName = session?.user?.name;
  const user: AuthUser | null = useMemo(() => {
    if (demo) return demoUser;
    if (!sessionUserId || loginRequired) return null;
    return { id: sessionUserId, email: sessionUserEmail, name: sessionUserName };
  }, [demo, sessionUserId, sessionUserEmail, sessionUserName, loginRequired]);

  useEffect(() => {
    const requireLogin = () => setLoginRequired(true);
    window.addEventListener(backendLoginRequiredEvent, requireLogin);
    return () => window.removeEventListener(backendLoginRequiredEvent, requireLogin);
  }, []);

  const fetchProfile = useCallback(async () => {
    try {
      const { data } = await api.get('/api/profile');
      setProfile(data);
    } catch (error) {
      if (!(error instanceof LoginRequiredError) && !isRecoverableApiError(error)) console.error('Unable to load the profile.');
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchProfile();
    } else {
      setProfile(null);
    }
  }, [user?.id, fetchProfile]);

  // Log in
  const signIn = async (email: string, password: string) => {
    try {
      const result = await nextAuthSignIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (!result || result.error) {
        if (result?.error === 'EmailNotVerified') return { error: 'EmailNotVerified' };
        const message = result?.error === 'ServiceUnavailable' ? 'Service unavailable. Please try again.' : 'Invalid email or password.';
        toast({ title: 'Authentication Error', description: message, variant: 'destructive' });
        return { error: message };
      }

      clearSuggestions();
      clearBackendToken();
      setLoginRequired(false);
      toast({
        title: 'Welcome back!',
        description: 'You have successfully logged in.',
      });

      return {};
    } catch (error) {
      console.error('Log in error:', error);
      return { error: error instanceof Error ? error.message : 'Failed to log in.' };
    }
  };

  // Registration always returns a neutral acknowledgement; verification follows.
  const signUp = async (email: string, password: string, fullName: string, isAdult: boolean) => {
    try {
      const response=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,fullName,isAdult}),cache:'no-store'});
      if(!response.ok){let code:unknown;try{code=(await response.json())?.code}catch{code=undefined}return {error: registerErrorMessage(response.status,code)};}
      sessionStorage.setItem('mindhaven-verification-email',email);
      return {};
    } catch { return {error:'Service unavailable. Please try again.'}; }
  };

  // Sign out
  const signOut = async () => {
    clearSuggestions();
    if (demo) return exitDemo();
    try {
      if (!navigator.locks) throw new Error('Unable to coordinate sign out.');
      await navigator.locks.request('mindhaven-access-token', async () => {
        const current=await fetch('/api/access-token',{credentials:'same-origin',cache:'no-store'});
        if(!current.ok) throw new Error('Unable to sign out. Please try again.');
        const {token}=await current.json();
        const response=await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/logout`,{method:'POST',headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
        if(!response.ok) throw new Error('Unable to sign out. Please try again.');
        clearBackendToken();setProfile(null);
        await nextAuthSignOut({redirect:false});
      });
      toast({
        title: 'Signed out',
        description: 'You have been successfully signed out.',
      });
    } catch (error) {
      console.error('Sign out error:', error);
      toast({
        title: 'Error',
        description: 'Failed to sign out. Please try again.',
        variant: 'destructive',
      });
    }
  };

  // Update profile
  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user || !profile) throw new Error('Profile unavailable');

    const { data } = await api.patch('/api/profile', updates);
    setProfile(data);
    toast({ title: 'Profile updated', description: 'Your name has been saved.' });
  };

  // Deleting the account cascades (via database foreign keys on every
  // relation to User) through all of the user's chat sessions, messages,
  // emergency contact, safety alerts, emotion analyses, journals, etc. — so
  // deleteAccount and deleteAllData both collapse into the same API call.
  const deleteAccount = async (password: string): Promise<{ error?: string }> => {
    if (!user) return { error: 'No user logged in' };
    if (demo) { exitDemo(); return {}; }

    try {
      await api.delete('/api/auth/account', { data: { password } });
      clearBackendToken();
      setProfile(null);
      await nextAuthSignOut({ redirect: false });

      toast({
        title: 'Account deleted',
        description: 'Your account has been permanently deleted.',
      });

      return {};
    } catch (error) {
      console.error('Delete account error:', error);
      return { error: error instanceof Error ? error.message : 'Failed to delete account.' };
    }
  };

  const deleteAllData = async (password: string): Promise<{ error?: string }> => {
    // All of the user's data lives on the User row via cascading relations,
    // so "delete all data" and "delete account" are the same operation here.
    return deleteAccount(password);
  };

  const value: AuthContextType = {
    user,
    demo,
    session: demo ? null : session,
    profile,
    loading,
    signIn,
    signUp,
    signOut,
    updateProfile,
    deleteAccount,
    deleteAllData,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
