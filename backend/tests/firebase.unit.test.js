import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { firebaseOptions, PROJECT, DEMO } from '../src/auth/firebase.js';
import { createFirebaseIdentity } from '../src/auth/firebaseIdentity.js';

const production = { NODE_ENV: 'production', FIREBASE_PROJECT_ID: PROJECT };
const local = { NODE_ENV: 'test', FIREBASE_PROJECT_ID: DEMO, FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099' };
test('Admin rejects missing credentials, malformed input, wrong project and unsafe emulator settings', () => {
  const wrong = Buffer.from(JSON.stringify({ type: 'service_account', project_id: 'other' })).toString('base64');
  for (const env of [production, { ...production, FIREBASE_SERVICE_ACCOUNT_JSON: 'bad' },
    { ...production, FIREBASE_SERVICE_ACCOUNT_JSON: wrong },
    { ...production, FIREBASE_PROJECT_ID: DEMO },
    { ...local, NODE_ENV: 'production' }, { ...local, FIREBASE_PROJECT_ID: PROJECT },
    { ...local, FIREBASE_AUTH_EMULATOR_HOST: 'example.invalid:9099' },
    { ...local, FIREBASE_AUTH_EMULATOR_HOST: undefined },
    { ...local, FIREBASE_SERVICE_ACCOUNT_JSON: wrong }]) {
    assert.throws(() => firebaseOptions(env), /Invalid Firebase Admin configuration/);
  }
  assert.deepEqual(firebaseOptions(local), { projectId: DEMO });
});

test('verify requests revocation checks, preserves user shape and fails closed on outages', async () => {
  let calls = 0;
  const now = Math.floor(Date.now() / 1000);
  const token = { uid: 'subject', sub: 'subject', email: 'synthetic', email_verified: true,
    firebase: { sign_in_provider: 'password' }, iat: now, auth_time: now, exp: now + 600 };
  const auth = { verifyIdToken: async (_, revoked) => {
    assert.equal(revoked, true);
    calls++;
    return token;
  } };
  const db = { user: { findUnique: async ({ where }) => {
    assert.deepEqual(where, { firebaseUid: token.uid });
    return { id: 'local', fullName: 'Fixture', emailVerifiedAt: new Date(), email: token.email };
  } } };
  const { requireAuth } = createFirebaseIdentity({ db, auth });
  const app = express().get('/', requireAuth, (req, res) => res.json([req.userId, req.user]));
  await request(app).get('/').expect(401);
  assert.equal(calls, 0);
  const get = () => request(app).get('/').set('Authorization', 'Bearer fixture');
  await get().expect(200, ['local', { id: 'local', role: 'user' }]);
  token.email_verified = false;
  await get().expect(403);
  token.email_verified = true;
  db.user.findUnique = async () => { throw Error('offline'); };
  await get().expect(503);
  auth.verifyIdToken = async () => { throw Error('offline'); };
  await get().expect(503);
});
