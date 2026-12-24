import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { fixtureAuth, fixtureToken } from './firebaseFixture.js';
import { bindUserId } from '../src/middleware/auth.js';
import { assertSafeTestDatabase } from './devDbGuard.js';
import prisma from '../src/lib/prisma.js';
import logger from '../src/utils/logger.js';
import config from '../src/config/index.js';

const deliveries = [];
const spoken = [];
const message = 'I want to die';
mock.module('../src/voice-service/index.js', { namedExports: {
  speechToTextGroq: async () => ({ transcript: message, language: 'en' })
} });
mock.module('../src/utils/voiceHelper.js', { namedExports: {
  textToSpeech: async text => { spoken.push(text); return { duration: 1 }; }
} });
const fake = { provider: 'gmail', configured: () => true, send: async ({ to }) => {
  deliveries.push(to);
  return { accepted: true };
} };
mock.module('../src/auth/emailService.js', { namedExports: { createEmailAdapter: () => fake } });
mock.module('../src/utils/translationHelper.js', { namedExports: {
  translateToEnglishIfNeeded: async text => ({ translatedText: text, sourceLang: 'en', needsTranslation: false }),
  translateBackToUserLanguage: async text => text, getLanguageName: () => 'English', isLanguageSupported: () => true
} });
mock.module('../src/text-service/index.js', { namedExports: { analyzeTextEmotion: async () => ({ emotion: 'neutral', confidence: 1 }) } });
const unsafe = ['Call 555', '0123'];
mock.module('../src/llm-service/index.js', { namedExports: {
  generateResponse: async () => ({ text: unsafe.join('') }),
  generateResponseStream: async (_, emit) => { unsafe.forEach(emit); return { text: unsafe.join('') }; }
} });

test('emulator identity, contact choice, provider acceptance, safe streaming and history', async () => {
  await assertSafeTestDatabase(prisma);
  const id = randomUUID();
  const address = () => randomUUID() + String.fromCharCode(64) + 'example.invalid';
  const recipient = address();
  const rollback = new Error('rollback');
  const old = config.safety.enableEmergencyAlerts;
  try {
    await assert.rejects(prisma.$transaction(async tx => {
      const db = new Proxy(tx, { get: (target, key) => key === '$transaction' ? work => work(tx) : target[key] });
      mock.module('../src/lib/prisma.js', { defaultExport: db });
      const { default: chat } = await import('../src/routes/chatRoutes.js');
      const { createOrUpdateEmergencyContact: save } = await import('../src/storage-service/index.js');
      await tx.user.create({ data: { id, email: address() } });
      const token = await fixtureToken(tx, id);
      const { requireVoiceConsent } = await import('../src/routes/wellbeingRoutes.js');
      const { changeConsent } = await import('../src/wellbeing/consents.js');
      const app = express().use(express.json(), fixtureAuth(tx), bindUserId)
        .use('/voice', requireVoiceConsent(tx)).use(chat);
      const auth = req => req.set('Authorization', 'Bearer ' + token);
      const send = () => auth(request(app).post('/message/stream')).send({ message }).expect(200);
      const codes = [];
      mock.method(logger, 'info', event => {
        if (event?.event === 'emergency alert skipped') codes.push(event.code);
      });
      config.safety.enableEmergencyAlerts = true;
      await save(id, 'Fixture', recipient, null, false);
      await send();
      assert.equal(deliveries.length, 0);
      assert.deepEqual(codes, ['NOTIFY_DISABLED']);
      await save(id, 'Fixture', recipient, null, true);
      const defaults = config.safety.highRiskKeywords;
      try {
        config.safety.highRiskKeywords = defaults.filter(key => key !== 'want to die');
        await auth(request(app).post('/message')).send({ message }).expect(200);
        assert.equal(deliveries.length, 0);
        assert.equal(codes.at(-1), 'NO_RISK');
      } finally { config.safety.highRiskKeywords = defaults; }
      const failures = [];
      mock.method(logger, 'error', (...args) => failures.push(...args.filter(arg => arg instanceof Error)));
      const res = await send();
      if (failures.length) throw failures[0];
      assert.ok(res.text.includes('event: support'));
      assert.ok(res.text.includes('event: done'));
      assert.ok(!res.text.includes('event: token') && !res.text.includes(unsafe[0]));
      assert.ok(deliveries.length === 1 && deliveries[0] === recipient);
      const data = JSON.parse(res.text.split('event: done\ndata: ')[1]);
      assert.equal(data.aiResponse.metadata.showSupport, true);
      assert.doesNotMatch(data.aiResponse.message, /\d/);
      const history = await auth(request(app).get('/sessions/' + data.sessionId + '/messages')).expect(200);
      assert.equal(history.body.data.messages.at(-1).metadata.showSupport, true);
      const sessions = await auth(request(app).get('/sessions')).expect(200);
      assert.equal(sessions.body.data.sessions.length, 3);
      assert.ok(sessions.body.data.sessions.every(row => /^Conversation \d{4}-\d{2}-\d{2}$/.test(row.session_title)));
      assert.equal(await tx.safetyAlert.count({ where: { userId: id, alertSent: true } }), 1);
      await changeConsent(tx, id, 'voice_processing', true);
      for (const path of ['/voice', '/voice/stream']) {
        const voice = await auth(request(app).post(path)).attach('audio', Buffer.from('fixture'),
          { filename: 'fixture.wav', contentType: 'audio/wav' }).expect(200);
        assert.ok(!voice.text.includes(unsafe[0]));
        assert.ok(voice.text.includes('"showSupport":true'));
      }
      assert.equal(spoken.length, 2);
      assert.ok(spoken.every(text => !/\d/.test(text)));
      assert.equal(deliveries.length, 3);
      throw rollback;
    }, { timeout: 60000 }), err => { if (err !== rollback) throw err; return true; });
    assert.equal(await prisma.user.count({ where: { id } }), 0);
  } finally {
    config.safety.enableEmergencyAlerts = old;
    await prisma.$disconnect();
  }
});
