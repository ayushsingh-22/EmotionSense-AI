import { randomBytes } from 'node:crypto';
import { DEMO, firebaseAuth, firebaseOptions } from '../src/auth/firebase.js';
import { createFirebaseIdentity } from '../src/auth/firebaseIdentity.js';

function emulator() {
  if (process.env.NODE_ENV !== 'test' || firebaseOptions(process.env).projectId !== DEMO) throw Error('Emulator required');
  return firebaseAuth();
}
export const fixtureAuth = db => createFirebaseIdentity({ db, auth: emulator() }).requireAuth;

export async function emulatorUser(email, verified = true) {
  const password = randomBytes(24).toString('hex');
  const { uid } = await emulator().createUser({ email, password, emailVerified: verified });
  const login = async () => {
    const base = 'http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST;
    const response = await fetch(base + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });
    if (!response.ok) throw Error('Emulator login failed');
    const { idToken } = await response.json();
    if (!idToken) throw Error('Missing emulator token');
    return idToken;
  };
  return { uid, token: await login(), login };
}

export async function fixtureToken(db, id) {
  const row = await db.user.findUniqueOrThrow({ where: { id } });
  const { uid, token } = await emulatorUser(row.email);
  await db.user.update({ where: { id }, data: {
    firebaseUid: uid, fullName: row.fullName || 'Fixture', emailVerifiedAt: new Date()
  } });
  return token;
}
