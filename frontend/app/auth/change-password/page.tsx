'use client';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { authRequest } from '@/lib/publicAuth';
import { clearBackendToken } from '@/lib/api';
import { PasswordChecklist } from '@/components/auth/PasswordChecklist';
import { validateNewPassword, PASSWORD_MIN_LENGTH } from '@/lib/passwordPolicy';
export default function ChangePasswordPage() {
  const { demo, user } = useAuth();
  const [currentPassword, setCurrent] = useState(''),
    [newPassword, setNew] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const router = useRouter();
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
      if (!navigator.locks) throw new Error('Secure session coordination is unavailable');
      await navigator.locks.request('mindhaven-access-token', async () => {
        const response = await fetch('/api/access-token', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) throw new Error('Unable to change password.');
        const { token } = await response.json();
        await authRequest('change-password', { currentPassword, newPassword }, token);
        clearBackendToken();
        await signOut({ redirect: false });
      });
      router.push('/auth/login');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-panel">
      <h1 className="text-2xl font-semibold">Change password</h1>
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
      </form>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
