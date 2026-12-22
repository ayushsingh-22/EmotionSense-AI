import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createPrivateKey } from 'node:crypto';

export const PROJECT = 'mindhaven-25b27';
export const DEMO = 'demo-mindhaven';
const invalid = () => { throw new Error('Invalid Firebase Admin configuration'); };

export function firebaseOptions(env) {
  const host = env.FIREBASE_AUTH_EMULATOR_HOST;
  const projectId = env.FIREBASE_PROJECT_ID;
  const encoded = env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (host !== undefined || env.NODE_ENV?.trim().toLowerCase() === 'test') {
    if (!['development', 'test'].includes(env.NODE_ENV) || projectId !== DEMO || encoded ||
        !/^127\.0\.0\.1:[1-9]\d{0,4}$/.test(host) || Number(host.split(':')[1]) > 65535) invalid();
    return { projectId };
  }
  if (projectId !== PROJECT || !encoded) invalid();
  try {
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.toString('base64') !== encoded) invalid();
    const key = JSON.parse(bytes.toString('utf8'));
    if (key.type !== 'service_account' || key.project_id !== PROJECT ||
        !key.client_email?.endsWith('@' + PROJECT + '.iam.gserviceaccount.com') ||
        createPrivateKey(key.private_key).asymmetricKeyType !== 'rsa') invalid();
    return { projectId, credential: cert({
      projectId, clientEmail: key.client_email, privateKey: key.private_key
    }) };
  } catch { invalid(); }
}

let singleton;
export function firebaseAuth() {
  if (!singleton) {
    const options = firebaseOptions(process.env);
    const app = initializeApp(options, 'mindhaven-identity');
    singleton = getAuth(app);
  }
  return singleton;
}

export const importedUid = id => 'neon-' + id;
