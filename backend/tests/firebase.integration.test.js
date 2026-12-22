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
import { bootstrap } from '../src/auth/firebaseIdentity.js';

const prefix = 'firebase-test-' + randomUUID();
const email = () => prefix + '-' + randomUUID() + '@example.invalid';
const where = { email: { startsWith: prefix, endsWith: '@example.invalid' } };
let app, approved = false;
before(async () => {
  await assertSafeTestDatabase(db);
  approved = true;
  app = buildApp();
});
after(async () => {
  try {
    if (approved) {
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
  const linked = await bootstrap(db, { uid: importedUid(existing.id), email: existing.email }, {});
  assert.ok(linked.id === existing.id);
  const retry = await importDevelopmentUsers(db, { ids, apply: true });
  assert.deepEqual([retry.recovered, retry.mapped, retry.imported, retry.conflicts], [1, 1, 0, 1]);
});
