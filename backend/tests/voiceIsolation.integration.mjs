// node --experimental-test-module-mocks --test tests/voiceIsolation.integration.mjs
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
const db = { userConsent: { findFirst: async () => ({ granted: true }) } };
const app = express().use((req, res, next) => { req.userId = 'phase2a-test-voice'; next(); },
  requireVoiceConsent(db), chat);
const upload = value => request(app).post('/transcribe')
  .attach('audio', Buffer.from(value), { filename: 'voice.wav', contentType: 'audio/wav' });

test('concurrent consented uploads have isolated files and remove them', async t => {
  t.mock.method(Date, 'now', () => 1740000000123);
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
