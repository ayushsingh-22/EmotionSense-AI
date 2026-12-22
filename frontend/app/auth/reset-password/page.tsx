'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authRequest } from '@/lib/publicAuth';
import { PasswordChecklist } from '@/components/auth/PasswordChecklist';
import { validateNewPassword, PASSWORD_MIN_LENGTH } from '@/lib/passwordPolicy';
export default function ResetPasswordPage() {
  const [email, setEmail] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return sessionStorage.getItem('mindhaven-reset-email') || '';
    } catch {
      return '';
    }
  }),
    [otp, setOtp] = useState(''),
    [password, setPassword] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateNewPassword(password, { email }).ok) {
      setMessage('Check the password requirements.');
      return;
    }
    setBusy(true);
    try {
      await authRequest('reset-password', { email, otp, password });
      sessionStorage.removeItem('mindhaven-reset-email');
      router.push('/auth/login');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to reset.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-panel">
      <h1 className="text-2xl font-semibold">Enter your reset code</h1>
      <p className="mt-2">If eligible, a code has been sent.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block">
          Email
          <input
            className="mt-2 block w-full rounded-2xl border p-3"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block">
          Reset code
          <input
            className="mt-2 block w-full rounded-2xl border p-3"
            inputMode="numeric"
            pattern="[0-9]{6}"
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <PasswordChecklist password={password} email={email} />
        <button
          disabled={busy}
          className="min-h-11 rounded-full bg-primary px-5 py-2 text-on-primary disabled:opacity-50"
        >
          Reset password
        </button>
      </form>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
