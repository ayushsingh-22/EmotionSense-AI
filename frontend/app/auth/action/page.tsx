'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  applyActionCode, checkActionCode, confirmPasswordReset, signOut, verifyPasswordResetCode,
} from 'firebase/auth';
import { browserAuth, errorCode, unavailable } from '@/lib/firebaseClient';
import { PasswordChecklist } from '@/components/auth/PasswordChecklist';
import { PASSWORD_MIN_LENGTH, validateNewPassword } from '@/lib/passwordPolicy';

const expired = 'This link is invalid or has expired. Please request another link.';
function actionError(err: unknown) {
  return ['auth/invalid-action-code', 'auth/expired-action-code', 'auth/user-disabled', 'auth/user-not-found']
    .includes(errorCode(err)) ? expired : unavailable;
}

export default function ActionPage() {
  const started = useRef(false);
  const reset = useRef<{ code: string; email: string } | null>(null);
  const [title, setTitle] = useState('Checking your link…');
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(true);
  const [requestReset, setRequestReset] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const code = params.get('oobCode');
    window.history.replaceState(null, '', '/auth/action');
    async function handle() {
      if (!code || !['resetPassword', 'verifyEmail', 'recoverEmail'].includes(mode ?? '')) {
        setTitle('Unable to use this link');
        setMessage(expired);
        return;
      }
      const auth = browserAuth();
      if (mode === 'resetPassword') {
        const email = await verifyPasswordResetCode(auth, code);
        reset.current = { code, email };
        setTitle('Choose a new password');
        return;
      }
      const action = await checkActionCode(auth, code);
      if (action.operation !== (mode === 'verifyEmail' ? 'VERIFY_EMAIL' : 'RECOVER_EMAIL')) {
        setTitle('Unable to use this link');
        setMessage(expired);
        return;
      }
      await applyActionCode(auth, code);
      await auth.authStateReady();
      if (auth.currentUser && auth.currentUser.email === action.data.email) await signOut(auth);
      setTitle(mode === 'verifyEmail' ? 'Email verified' : 'Email restored');
      setMessage(mode === 'verifyEmail' ? 'Log in to continue.' : 'Reset your password to secure your account.');
      setRequestReset(mode === 'recoverEmail');
    }
    void handle().catch(err => {
      setTitle('Unable to use this link');
      setMessage(actionError(err));
      setRequestReset(mode === 'resetPassword');
    }).finally(() => setBusy(false));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const pending = reset.current;
    if (!pending || busy) return;
    if (!validateNewPassword(password, { email: pending.email }).ok) {
      setMessage('Check the password requirements.');
      return;
    }
    setBusy(true);
    try {
      const auth = browserAuth();
      await confirmPasswordReset(auth, pending.code, password);
      reset.current = null;
      setPassword('');
      if (auth.currentUser?.email === pending.email) await signOut(auth);
      setTitle('Password updated');
      setMessage('Log in with your new password.');
    } catch (err) {
      if (errorCode(err) === 'auth/weak-password' || errorCode(err) === 'auth/password-does-not-meet-requirements') {
        setMessage('Check the password requirements.');
      } else {
        setMessage(actionError(err));
        if (actionError(err) === expired) {
          reset.current = null;
          setRequestReset(true);
          setTitle('Unable to use this link');
        }
      }
    } finally { setBusy(false); }
  }

  return <div className="auth-panel">
    <h1 className="text-2xl font-semibold">{title}</h1>
    {reset.current && <form onSubmit={submit} className="mt-6 space-y-4">
      <label className="block">New password
        <input className="mt-2 block w-full rounded-2xl border p-3" type="password"
          aria-describedby="password-rules" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH}
          required value={password} onChange={e => setPassword(e.target.value)} />
      </label>
      <PasswordChecklist password={password} email={reset.current.email} />
      <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-primary px-5 py-2 text-on-primary disabled:opacity-50">Reset password</button>
    </form>}
    {message && <p className="mt-2" role="status">{message}</p>}
    {!busy && !reset.current && <div className="mt-6 space-y-4">
      <Link className="underline" href={requestReset ? '/auth/forgot-password' : '/auth/login'}>
        {requestReset ? 'Reset password' : 'Log in'}
      </Link>
    </div>}
  </div>;
}
