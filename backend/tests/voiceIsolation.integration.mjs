// Run through npm run test:integration with the ephemeral emulator.
import { randomUUID } from 'node:crypto';
import { fixtureAuth, emulatorUser } from './firebaseFixture.js';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import express from 'express';
import request from 'supertest';
import { requireVoiceConsent } from '../src/routes/wellbeingRoutes.js';

let transcribe;
mock.module('../src/voice-service/index.js', {
  namedExports: { speechToTextGroq: path => transcribe(path) }
});
const { default: chat } = await import('../src/routes/chatRoutes.js');
const userId = randomUUID();
const email = randomUUID() + '@example.invalid';
const { token, uid } = await emulatorUser(email);
const db = { user: { findUnique: async ({ where }) => where.firebaseUid === uid
  ? { id: userId, fullName: 'Fixture', email, emailVerifiedAt: new Date() } : null }, userConsent: { findFirst: async () => ({ granted: true }) } };
const app = express().use(fixtureAuth(db),
  requireVoiceConsent(db), chat);
const upload = value => request(app).post('/transcribe')
  .set('Authorization', 'Bearer ' + token).attach('audio', Buffer.from(value), { filename: 'voice.wav', contentType: 'audio/wav' });

test('concurrent consented uploads have isolated files and remove them', async t => {
  const fixed = Date.now();
  t.mock.method(Date, 'now', () => fixed);
  const paths = [];
  const { promise, resolve } = Promise.withResolvers();
  transcribe = async path => {
    paths.push(path);
    if (paths.length === 2) resolve();
    await promise;
    return { transcript: fs.readFileSync(path, 'utf8') };
  };
  const replies = await Promise.all([upload('first'), upload('second')]);
  assert.equal(new Set(paths).size, 2);
  assert.deepEqual(replies.map(r => r.body.data.text), ['first','second']);
  assert.ok(paths.every(path => !fs.existsSync(path)));
});

test('transcription errors return a generic failure and clean up', async () => {
  let file;
  transcribe = async path => { file = path; return { transcript: '', error: 'private-provider-detail' }; };
  const response = await upload('fixture');
  assert.equal(response.status, 500);
  assert.equal(response.body.success, false);
  assert.ok(!response.text.includes('private-provider-detail'));
  assert.equal(fs.existsSync(file), false);
});
