import Link from 'next/link';

export default function ResetPasswordPage() {
  return <div className="auth-panel">
    <h1 className="text-2xl font-semibold">Check your email</h1>
    <p className="mt-2">If eligible, you’ll receive a link to choose a new password.</p>
    <div className="mt-6 space-y-4">
      <Link className="underline" href="/auth/login">Back to log in</Link>
    </div>
  </div>;
}
