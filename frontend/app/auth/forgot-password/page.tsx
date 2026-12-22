'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { sendPasswordResetEmail } from 'firebase/auth';
import { browserAuth, errorCode, unavailable } from '@/lib/firebaseClient';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await sendPasswordResetEmail(browserAuth(), email.trim());
      router.push('/auth/reset-password');
    } catch (err) {
      if (['auth/user-not-found', 'auth/invalid-email', 'auth/user-disabled'].includes(errorCode(err))) {
        router.push('/auth/reset-password');
      } else setMessage(unavailable);
    } finally { setBusy(false); }
  }
  return <div className="auth-panel">
    <h1 className="text-2xl font-semibold">Reset password</h1>
    <p className="mt-2">If eligible, you’ll receive a link to reset your password.</p>
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label className="block">Email
        <input className="mt-2 block w-full rounded-2xl border p-3" type="email" required
          value={email} onChange={e => setEmail(e.target.value)} />
      </label>
      <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-primary px-5 py-2 text-on-primary disabled:opacity-50">Send reset link</button>
    </form>
    {message && <p role="status">{message}</p>}
  </div>;
}
