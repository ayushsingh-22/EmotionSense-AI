'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authMessage, browserAuth, resendDeadline, sendVerification } from '@/lib/firebaseClient';

export default function VerifyEmailPage() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const router = useRouter();
  const refresh = () => setSeconds(Math.max(0, Math.ceil((resendDeadline() - Date.now()) / 1000)));
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 1000);
    return () => clearInterval(id);
  }, []);
  async function resend() {
    setBusy(true);
    try {
      const auth = browserAuth();
      await auth.authStateReady();
      await sendVerification(auth.currentUser);
      setMessage('If eligible, a verification link will be sent. You can also log in to request a new link.');
    } catch (err) { setMessage(authMessage(err)); }
    finally { refresh(); setBusy(false); }
  }
  return <div className="auth-panel">
    <h1 className="text-2xl font-semibold">Check your email</h1>
    <p className="mt-2">If eligible, you’ll receive a link to verify your email. Open it, then log in to continue.</p>
    <div className="mt-6 space-y-4">
      <button onClick={() => router.push('/auth/login' + window.location.search)}
        className="min-h-11 rounded-full bg-primary px-5 py-2 text-on-primary disabled:opacity-50">Log in</button>
    </div>
    <button disabled={busy || seconds > 0} onClick={resend} className="mt-4 underline">
      {seconds ? `Request another link in ${seconds}s` : 'Resend link'}
    </button>
    {message && <p role="status" className="mt-4">{message}</p>}
  </div>;
}
