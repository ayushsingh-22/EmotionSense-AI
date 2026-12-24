'use client';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { updatePassword } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { accountAction, confirmIdentity } from '@/lib/accountAuth';
import { authMessage, browserAuth } from '@/lib/firebaseClient';
import { PasswordChecklist } from '@/components/auth/PasswordChecklist';
import { validateNewPassword, PASSWORD_MIN_LENGTH } from '@/lib/passwordPolicy';
export default function ChangePasswordPage() {
  const { demo, user, signOut, googleOnly } = useAuth();
  const [currentPassword, setCurrent] = useState(''),
    [newPassword, setNew] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function logoutAll() {
    if (busy || demo) return;
    setBusy(true);
    try {
      const identity = browserAuth().currentUser;
      if (!identity) throw new Error();
      await accountAction('logout-all', identity);
      await signOut();
      router.replace('/auth/login');
    } catch (err) { setMessage(authMessage(err)); }
    finally { setBusy(false); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !validateNewPassword(newPassword, { email: user?.email ?? '', fullName: user?.name ?? undefined }).ok
    ) {
      setMessage('Check the password requirements.');
      return;
    }
    if (demo) {
      setMessage('Password change simulated. No password was saved.');
      setCurrent('');
      setNew('');
      return;
    }
    setBusy(true);
    try {
      const identity = await confirmIdentity(currentPassword);
      await updatePassword(identity, newPassword);
      try {
        // A password change can invalidate the previous refresh token.
        const renewed = await confirmIdentity(newPassword);
        await accountAction('logout-all', renewed);
      } catch {
        setMessage('Password updated. We could not confirm sign-out on all devices. Log in again and use Sign out on all devices.');
        setCurrent('');
        setNew('');
        return;
      }
      await signOut();
      router.push('/auth/login');
    } catch (err) {
      setMessage(authMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-panel">
      <h1 className="text-2xl font-semibold">{googleOnly ? 'Account security' : 'Change password'}</h1>
      {googleOnly ? <p className="mt-2">You sign in with Google. Manage your password in your Google Account.</p> : <>
      <p className="mt-2">
        {demo
          ? 'Use any test values. Never enter your real password.'
          : 'Changing your password signs you out on every device.'}
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block">
          Current password
          <input
            className="mt-2 block w-full rounded-2xl border p-3"
            autoComplete={demo ? 'off' : undefined}
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </label>
        <label className="block">
          New password
          <input
            className="mt-2 block w-full rounded-2xl border p-3"
            type="password"
            aria-describedby="password-rules"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            required
            value={newPassword}
            onChange={(e) => setNew(e.target.value)}
          />
        </label>
        <PasswordChecklist
          password={newPassword}
          email={user?.email ?? ''}
          fullName={user?.name ?? undefined}
        />
        <button
          disabled={busy}
          className="min-h-11 rounded-full bg-primary px-5 py-2 text-on-primary disabled:opacity-50"
        >
          Change password
        </button>
      </form></>}
      {!demo && <button type="button" className="mt-4 underline" disabled={busy} onClick={logoutAll}>Sign out on all devices</button>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
