import { EmailAuthProvider, getIdToken, reauthenticateWithCredential, type User } from 'firebase/auth';
import { googleOnly, confirmGoogle } from './googleAuth';
import { browserAuth, unavailable } from './firebaseClient';

export async function confirmIdentity(password: string) {
  const auth = browserAuth();
  const user = auth.currentUser;
  if (!user?.email || !user.emailVerified) throw new Error(unavailable);
  if (googleOnly(user)) await confirmGoogle(user);
  else await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  if (auth.currentUser !== user) throw new Error(unavailable);
  return user;
}

async function headersFor(user: User) {
  const token = await getIdToken(user, true);
  if (browserAuth().currentUser !== user) throw new Error(unavailable);
  return { Authorization: 'Bearer ' + token };
}

export async function reauthenticatedHeaders(password: string) {
  return headersFor(await confirmIdentity(password));
}

export async function accountAction(action: 'account' | 'logout-all', identity: User) {
  const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
  const response = await fetch(base.replace(/\/$/, '') + '/api/auth/' + action, {
    method: action === 'account' ? 'DELETE' : 'POST',
    headers: { ...await headersFor(identity), 'Content-Type': 'application/json' },
    body: '{}', cache: 'no-store', credentials: 'omit', redirect: 'error'
  });
  if (!response.ok) throw new Error(unavailable);
  return { pending: response.status === 202 };
}
