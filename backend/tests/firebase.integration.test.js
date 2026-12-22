import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import db from '../src/lib/prisma.js';
import { assertSafeTestDatabase } from './devDbGuard.js';
import { emulatorUser } from './firebaseFixture.js';
import { firebaseAuth, importedUid } from '../src/auth/firebase.js';
import { buildApp } from '../src/server.js';
import { importDevelopmentUsers } from '../scripts/firebase-import.mjs';
import { createPasswordService } from '../src/auth/passwordService.js';
import { finishDeletion, eraseAccount } from '../src/auth/accountDeletion.js';
import { createFirebaseIdentity } from '../src/auth/firebaseIdentity.js';
import express from 'express';
import { bootstrap } from '../src/auth/firebaseIdentity.js';

const prefix = 'firebase-test-' + randomUUID();
const email = () => prefix + '-' + randomUUID() + '@example.invalid';
const where = { email: { startsWith: prefix, endsWith: '@example.invalid' } };
let app, approved = false;
const jobs = [];
before(async () => {
  await assertSafeTestDatabase(db);
  approved = true;
  app = buildApp();
});
after(async () => {
  try {
    if (approved) {
      for (const uid of jobs) await finishDeletion(db, firebaseAuth(), uid, new Date(Date.now() + 7200000));
      assert.equal(await db.firebaseDeletionJob.count({ where: { firebaseUid: { in: jobs } } }), 0);
      await db.user.deleteMany({ where });
      assert.equal(await db.user.count({ where }), 0);
    }
  } finally { await db.$disconnect(); }
});
const call = (token, body) => request(app).post('/api/auth/bootstrap')
  .set('Authorization', 'Bearer ' + token).send(body);
const me = token => request(app).get('/api/auth/me').set('Authorization', 'Bearer ' + token);
const data = { name: 'Fixture', isAdult: true };

test('unverified account cannot bootstrap or read data', async () => {
  const { token, uid } = await emulatorUser(email(), false);
  await call(token, data).expect(403);
  await me(token).expect(403);
  assert.equal(await db.user.count({ where: { firebaseUid: uid } }), 0);
});

test('verified registration, adult gate, race and UUID ownership', async () => {
  const { token, uid } = await emulatorUser(email());
  await me(token).expect(403);
  await call(token, { name: 'Fixture', isAdult: 'true' }).expect(403);
  await call(token, { ...data, name: '  ' }).expect(403);
  const responses = await Promise.all(Array.from({ length: 4 }, () => call(token, data)));
  assert.deepEqual(responses.map(r => r.status), [200, 200, 200, 200]);
  const rows = await db.user.findMany({ where: { firebaseUid: uid } });
  assert.equal(rows.length, 1);
  assert.ok(responses.every(r => r.body.user.id === rows[0].id && !r.text.includes(uid)));
  assert.ok(rows[0].passwordHash === null);
  await me(token).expect(200);
  await request(app).get('/api/profile').set('Authorization', 'Bearer ' + token)
    .query({ userId: randomUUID() }).expect(403);
  await request(app).post('/api/auth/refresh').send({}).expect(404);
});

test('a verified email match with an unrelated UID cannot claim existing data', async () => {
  const address = email();
  const row = await db.user.create({ data: { email: address } });
  const { token } = await emulatorUser(address);
  await call(token, data).expect(403);
  assert.equal((await db.user.findUnique({ where: { id: row.id } })).firebaseUid, null);
});

test('invalid audience, issuer, time bounds and revocation fail closed', async () => {
  const { token, uid } = await emulatorUser(email());
  const [header, body] = token.split('.');
  const claims = JSON.parse(Buffer.from(body, 'base64url'));
  // Only unsigned emulator tokens are varied here.
  for (const overrides of [{ aud: 'demo-other' }, { iss: 'wrong' }, { exp: 1 }, { iat: claims.exp }]) {
    const modified = Buffer.from(JSON.stringify({ ...claims, ...overrides })).toString('base64url');
    await me(header + '.' + modified + '.').expect(401);
  }
  await call(token, data).expect(200);
  await new Promise(resolve => setTimeout(resolve, 1100));
  await firebaseAuth().revokeRefreshTokens(uid);
  await me(token).expect(401);
  await request(app).post('/api/me/export').set('Authorization', 'Bearer ' + token).send({}).expect(401);
});

test('import previews, preserves verification, resumes and never overwrites collisions', async () => {
  const passwordHash = await createPasswordService({ cost: 4, minLength: 12 }).hash(randomUUID());
  const existing = await db.user.create({ data: {
    email: email(), emailVerifiedAt: new Date(), passwordHash, fullName: 'Imported'
  } });
  const missing = await db.user.create({ data: { email: email() } });
  const collision = await db.user.create({ data: { email: email() } });
  await emulatorUser(collision.email);
  const ids = [existing.id, missing.id, collision.id];
  const preview = await importDevelopmentUsers(db, { ids });
  assert.deepEqual([preview.eligible, preview.conflicts, preview.missing], [2, 1, 2]);
  assert.equal(await db.user.count({ where: { id: { in: ids }, firebaseUid: null } }), 3);
  const applied = await importDevelopmentUsers(db, { ids, apply: true });
  assert.equal(applied.imported, 2);
  const imported = (await firebaseAuth().listUsers()).users.find(user => user.uid === importedUid(existing.id));
  assert.ok(imported?.passwordHash && Buffer.from(imported.passwordHash, 'base64url').equals(Buffer.from(passwordHash)));
  for (const row of [existing, missing]) {
    const account = await firebaseAuth().getUser(importedUid(row.id));
    assert.equal(account.emailVerified, !!row.emailVerifiedAt);
    assert.ok(account.email === row.email);
  }
  await db.user.updateMany({ where: { id: { in: ids } }, data: { firebaseUid: null } });
  const linked = await bootstrap(db, { uid: importedUid(existing.id), email: existing.email }, {}, undefined, firebaseAuth());
  assert.ok(linked.id === existing.id);
  const retry = await importDevelopmentUsers(db, { ids, apply: true });
  assert.deepEqual([retry.recovered, retry.mapped, retry.imported, retry.conflicts], [1, 1, 0, 1]);
});

test('logout-all revokes two emulator devices and permits a fresh login', async () => {
  const { token, login } = await emulatorUser(email());
  await call(token, data).expect(200);
  // The calling session must predate the second device by at least one clock tick.
  await new Promise(resolve => setTimeout(resolve, 1100));
  const other = await login();
  await me(other).expect(200);
  await request(app).post('/api/auth/logout-all').set('Authorization', 'Bearer ' + token).send({}).expect(200);
  await me(token).expect(401);
  await me(other).expect(401);
  await me(await login()).expect(200);
});

test('recent sign-in required for export and deletion even with a fresh issued-at time', async t => {
  const address = email();
  const { uid, token } = await emulatorUser(address);
  await bootstrap(db, { uid, email: address }, data, undefined, firebaseAuth());
  const [header, body] = token.split('.');
  const claims = JSON.parse(Buffer.from(body, 'base64url'));
  // Keep auth_time at the actual login (backdating it would predate account
  // creation and trigger revocation). Advance the clock and simulate refresh.
  const later = Date.now() + 600000;
  t.mock.method(Date, 'now', () => later);
  claims.iat = Math.floor(later / 1000);
  const stale = header + '.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.';
  await me(stale).expect(200);
  for (const req of [request(app).delete('/api/auth/account'), request(app).post('/api/me/export')]) {
    await req.set('Authorization', 'Bearer ' + stale).send({}).expect(403);
  }
  await me(token).expect(200);
});

test('provider outage queues a durable retry and prevents duplicate deletion and bootstrap', async () => {
  const address = email();
  const { uid, token } = await emulatorUser(address);
  jobs.push(uid);
  const admin = firebaseAuth();
  let calls = 0;
  const failing = {
    verifyIdToken: admin.verifyIdToken.bind(admin),
    getUser: admin.getUser.bind(admin),
    async deleteUser() { calls++; throw Error('offline'); }
  };
  const routes = createFirebaseIdentity({ db, auth: failing, transactionOptions: { timeout: 15000 } });
  const isolated = express().use(express.json()).use(routes.router);
  const send = method => request(isolated)[method](method === 'delete' ? '/account' : '/bootstrap')
    .set('Authorization', 'Bearer ' + token);
  await send('post').send(data).expect(200);
  const where = { firebaseUid: uid };
  await send('delete').send({}).expect(202);
  assert.equal(await db.user.count({ where }), 0);
  assert.equal(await db.firebaseDeletionJob.count({ where }), 1);
  await send('delete').send({}).expect(202);
  await send('post').send(data).expect(403);
  assert.equal(calls, 1);
  assert.ok(await finishDeletion(db, admin, uid, new Date(Date.now() + 120000)));
  await assert.rejects(admin.getUser(uid), e => e.code === 'auth/user-not-found');
  assert.equal(await db.firebaseDeletionJob.count({ where }), 0);
  assert.ok(await finishDeletion(db, admin, uid));
  await send('post').send(data).expect(401);
  assert.equal(await db.user.count({ where }), 0);
});

test('a lost provider response is safe to retry and a failed transaction never deletes Firebase', async () => {
  const address = email();
  const { uid } = await emulatorUser(address);
  jobs.push(uid);
  const admin = firebaseAuth();
  await bootstrap(db, { uid, email: address }, data, undefined, admin);
  const failed = { $transaction: work => db.$transaction(async tx => {
    await work(tx);
    throw Error('rollback');
  }, { timeout: 15000 }) };
  await assert.rejects(eraseAccount(failed, admin, uid, address), /rollback/);
  const where = { firebaseUid: uid };
  assert.equal(await db.user.count({ where }), 1);
  assert.equal(await db.firebaseDeletionJob.count({ where }), 0);
  assert.ok(await admin.getUser(uid));
  const lost = { async deleteUser(id) { await admin.deleteUser(id); throw Error('response lost'); } };
  assert.equal(await eraseAccount(db, lost, uid, address, { timeout: 15000 }), 'pending');
  assert.ok(await finishDeletion(db, admin, uid, new Date(Date.now() + 120000)));
  assert.equal(await db.firebaseDeletionJob.count({ where }), 0);
});
