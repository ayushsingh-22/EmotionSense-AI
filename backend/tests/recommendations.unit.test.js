import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import express from 'express';
import request from 'supertest';
import { recommend, MOODS, MINUTES, rotationKey, timeOfDay, localParts, feedbackScore, RULES_VERSION } from '../src/recommendations/engine.js';
import { reasonText, BANNED_REASON_WORDS, SUPPORT_BLOCK, needsSupport, REASON_CODES } from '../src/recommendations/reasons.js';
import { encodeContext, decodeContext } from '../src/recommendations/contextCode.js';
import { parseRecommendationInput, createRecommendationRun, purgeRecommendationRuns } from '../src/recommendations/service.js';
import { mountRecommendations } from '../src/routes/recommendationRoutes.js';

const published = JSON.parse(fs.readFileSync(new URL('../../content/catalog.json', import.meta.url), 'utf8')).items.filter(i => i.status === 'published');
const catalog = published.map(i => ({ id: i.id, title: i.title, type: i.type, durationSeconds: i.durationSeconds, needTags: i.needTags, hasAudio: true, imageUrl: null }));
const byTitle = t => catalog.find(c => c.title === t);
const IST_22 = new Date('2026-11-29T16:30:00Z'); // 22:00 in Asia/Kolkata → late_evening
const base = { now: IST_22, userId: 'golden-user', timeZone: 'Asia/Kolkata', catalog, activityTypes: [], personalized: false };
const run = (input, ctx = {}) => recommend({ feeling: null, energy: null, minutes: null, distress: false, ...input }, { ...base, ...ctx });

test('golden: anxious, 10 minutes, 22:00 IST, no consent → 4-7-8, Soft Rain, Box (hand-derived scores)', () => {
  const r = run({ feeling: 'anxious', minutes: 10 });
  assert.equal(r.timeOfDay, 'late_evening'); assert.equal(r.localDate, '2026-11-29');
  assert.deepEqual(r.items.map(i => [i.item.title, i.score]), [['4-7-8 Breathing', 0.875], ['Soft Rain', 0.655], ['Box Breathing', 0.695]]);
  assert.deepEqual(r.items.map(i => i.position), [1, 2, 3]);
  assert.equal(reasonText(r.items[0].reasonCodes, { feeling: 'anxious', minutes: 10, timeOfDay: r.timeOfDay }), "Because you said you feel anxious and it's late evening");
});

test('determinism: identical inputs (incl. date) give identical output', () => {
  const a = JSON.stringify(run({ feeling: 'stressed', energy: 'low', minutes: 20 }));
  for (let i = 0; i < 5; i++) assert.equal(JSON.stringify(run({ feeling: 'stressed', energy: 'low', minutes: 20 })), a);
});

test('daily rotation: stable within a local day, varies across days; independent of history', () => {
  const tie = d => run({ feeling: 'anxious', minutes: 10 }, { now: new Date(d) }).items[1].item.title;
  assert.equal(tie('2026-11-29T16:30:00Z'), 'Soft Rain');
  assert.equal(tie('2026-11-29T17:30:00Z'), 'Soft Rain', 'same IST date (23:00) → same order');
  assert.equal(tie('2026-11-30T16:30:00Z'), 'Brown Noise', 'next day → rotated');
  assert.equal(rotationKey('u', '2026-11-29', 'c'), rotationKey('u', '2026-11-29', 'c'));
  assert.notEqual(rotationKey('u', '2026-11-29', 'c'), rotationKey('u', '2026-11-30', 'c'));
  // With consent but no history, the rotation still decides the tie the same way.
  assert.equal(run({ feeling: 'anxious', minutes: 10 }, { personalized: true, feedback: [], sessions: [] }).items.length, 3);
});

test('items shorter than 60 s (Gentle Chime) are never recommended, for any input or time', () => {
  const chime = byTitle('Gentle Chime'); assert.ok(chime && chime.durationSeconds < 60);
  for (const feeling of MOODS) for (const minutes of [null, ...MINUTES]) for (const hour of [0, 3, 6, 9, 12, 15, 18, 21, 23]) for (const distress of [false, true]) {
    const r = run({ feeling, minutes, distress }, { now: new Date(Date.UTC(2026, 10, 29, hour)), timeZone: 'UTC' });
    assert.ok(!r.items.some(i => i.contentItemId === chime.id), `${feeling}/${minutes}/${hour}/${distress}`);
  }
});

test('diversity: picks span types when possible; a second same-type pick needs a clear lead', () => {
  const r = run({ feeling: 'anxious', minutes: 10 });
  assert.deepEqual(r.items.map(i => i.item.type), ['breathing', 'sleep', 'breathing']);
  // Matched items are never displaced by unmatched ones: "tired" at midnight matches only the
  // three sleep tracks, so all three are sleep (fill is used only when fewer than 3 match).
  const tired = run({ feeling: 'tired' }, { now: new Date('2026-11-29T18:30:00Z') }); // 00:00 IST, night
  assert.deepEqual(tired.items.map(i => i.item.type), ['sleep', 'sleep', 'sleep']);
  assert.ok(tired.items.every(i => i.parts.N > 0));
  // When fewer than 3 match, fill comes from the rest: "calm" (mindfulness, focus) matches only the
  // two focus-tagged items: Pink Noise 0.745 (sleep fits late evening) then Box Breathing 0.695.
  const calm = run({ feeling: 'calm' });
  assert.deepEqual(calm.items.slice(0, 2).map(i => [i.item.title, i.score]), [['Pink Noise', 0.745], ['Box Breathing', 0.695]]);
  assert.equal(calm.items[2].reasonCodes[0], 'gentle_default');
});

test('0, 1 and 2 eligible items: returns what exists, no padding or repeats', () => {
  assert.deepEqual(run({ feeling: 'calm' }, { catalog: [] }).items, []);
  assert.equal(run({ feeling: 'calm' }, { catalog: [byTitle('Box Breathing')] }).items.length, 1);
  const two = run({ feeling: 'calm' }, { catalog: [byTitle('Box Breathing'), byTitle('Pink Noise'), byTitle('Gentle Chime')] });
  assert.equal(two.items.length, 2); assert.equal(new Set(two.items.map(i => i.contentItemId)).size, 2);
  assert.equal(run({ feeling: 'calm' }, { catalog: [{ ...byTitle('Box Breathing'), hasAudio: false }] }).items.length, 0, 'no audio → not recommended');
  // Too long for the time available (d > 2t) → ineligible.
  assert.ok(run({ feeling: 'tired', minutes: 5 }).items.every(i => i.item.durationSeconds <= 600));
});

test('distress: feeling optional, only breathing/meditation, grounding reasons, support block', () => {
  assert.equal(parseRecommendationInput({}), null, 'feeling required without distress');
  assert.equal(parseRecommendationInput({ distress: false }), null);
  assert.deepEqual(parseRecommendationInput({ distress: true }), { feeling: null, energy: null, minutes: null, distress: true, timezone: null });
  const r = run({ distress: true });
  assert.ok(r.items.length > 0 && r.items.every(i => ['breathing', 'meditation'].includes(i.item.type)));
  assert.ok(r.items.every(i => i.reasonCodes[0] === 'grounding'));
  assert.equal(needsSupport({ distress: true }), true); assert.equal(needsSupport({ feeling: 'overwhelmed' }), true); assert.equal(needsSupport({ feeling: 'sad' }), false);
});

test('support wording: Tele-MANAS + 112 + trusted person, pending review, never points to the AI chat, no "fix" language', () => {
  const text = [SUPPORT_BLOCK.title, ...SUPPORT_BLOCK.body].join(' ');
  assert.equal(SUPPORT_BLOCK.reviewStatus, 'PENDING_SAFETY_REVIEW');
  for (const must of ['14416', '112', 'someone you trust']) assert.ok(text.includes(must), must);
  for (const banned of [/\bchat\b/i, /\bAI\b/, /assistant/i, /\bfix/i, /calm down/i, /\bjust\b/i, /cheer up/i, /you should/i]) assert.doesNotMatch(text, banned);
  assert.deepEqual(SUPPORT_BLOCK.contacts.map(c => c.tel), ['14416', '1-800-891-4416', '112']);
});

test('reasons: every generated reason text is free of medical/outcome claims (banned-word test)', () => {
  const texts = new Set();
  for (const feeling of [null, ...MOODS]) for (const minutes of [null, ...MINUTES]) for (const hour of [1, 8, 14, 19, 22]) for (const distress of [false, true]) {
    if (!feeling && !distress) continue;
    const r = run({ feeling, minutes, distress }, { now: new Date(Date.UTC(2026, 10, 29, hour)), timeZone: 'UTC', activityTypes: ['breathing'] });
    for (const i of r.items) { assert.ok(i.reasonCodes.length >= 1 && i.reasonCodes.length <= 2); i.reasonCodes.forEach(c => assert.ok(REASON_CODES.includes(c))); texts.add(reasonText(i.reasonCodes, { feeling, minutes, timeOfDay: r.timeOfDay, type: i.item.type })); }
  }
  for (const code of REASON_CODES) { texts.add(reasonText([code], { feeling: 'sad', minutes: 10, timeOfDay: 'night', type: 'breathing' })); texts.add(reasonText(['feeling_match', code], { feeling: 'sad', minutes: 10, timeOfDay: 'night', type: 'sleep' })); }
  assert.ok(texts.size > 10);
  for (const t of texts) for (const re of BANNED_REASON_WORDS) assert.doesNotMatch(t, re, t);
});

test('preferences are used without consent (D3); history terms are not', () => {
  const noPref = run({ feeling: 'neutral' }), prefSleep = run({ feeling: 'neutral' }, { activityTypes: ['sleep'] });
  assert.ok(prefSleep.items[0].parts.P === 1 && prefSleep.items[0].item.type === 'sleep');
  assert.ok(noPref.items.every(i => i.parts.F === 0 && i.parts.R === 0));
});

test('learning loop: feedback moves a score by at most ±0.075 and helped_before needs ≥2 positive feedbacks', () => {
  const id = byTitle('Box Breathing').id, now = IST_22;
  const many = (v, n) => Array.from({ length: n }, (_, k) => ({ contentItemId: id, type: 'breathing', helpfulness: v, submittedAt: new Date(now - k * 3600000) }));
  const fUp = feedbackScore(many('better', 50), id, 'breathing', now).F, fDown = feedbackScore(many('worse', 50), id, 'breathing', now).F;
  assert.ok(fUp < 1 && fUp > 0.9 && fDown > -1 && fDown < -0.9);
  const plain = run({ feeling: 'stressed' }, { personalized: true }).items.find(i => i.contentItemId === id);
  const loved = run({ feeling: 'stressed' }, { personalized: true, feedback: many('better', 50) }).items.find(i => i.contentItemId === id);
  assert.ok(loved.score - plain.score <= 0.075 + 1e-9 && loved.score > plain.score);
  assert.ok(loved.reasonCodes.includes('helped_before'));
  const once = run({ feeling: 'stressed' }, { personalized: true, feedback: many('better', 1) }).items.find(i => i.contentItemId === id);
  assert.ok(!once.reasonCodes.includes('helped_before'));
  // Decay: 120-day-old feedback is outside the 90-day window.
  assert.equal(feedbackScore([{ contentItemId: id, type: 'breathing', helpfulness: 'better', submittedAt: new Date(now - 120 * 86400000) }], id, 'breathing', now).F, 0);
  // Repeat penalty demotes an item started an hour ago.
  const recent = run({ feeling: 'stressed' }, { personalized: true, sessions: [{ contentItemId: id, startedAt: new Date(now - 3600000) }] }).items.find(i => i.contentItemId === id);
  assert.ok(!recent || recent.score < plain.score);
});

test('time of day buckets and timezone handling', () => {
  assert.deepEqual([4, 5, 11, 12, 16, 17, 20, 21, 23, 0].map(timeOfDay), ['night', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening', 'late_evening', 'late_evening', 'night']);
  assert.deepEqual(localParts(IST_22, 'Asia/Kolkata'), { hour: 22, date: '2026-11-29', timeZone: 'Asia/Kolkata' });
  assert.equal(localParts(IST_22, 'Not/AZone').timeZone, 'UTC');
});

test('context_code: never contains distress; feeling/energy only when personalized; decoder enforces it', () => {
  const basic = encodeContext({ timeOfDay: 'night', minutes: 10, personalized: false, feeling: 'sad', energy: 'low' });
  assert.equal(basic, 'v1|tod=night|t=10|c=0');
  const full = encodeContext({ timeOfDay: 'night', minutes: null, personalized: true, feeling: 'sad', energy: 'low' });
  assert.equal(full, 'v1|tod=night|t=none|f=sad|e=low|c=1');
  assert.deepEqual(decodeContext(full), { timeOfDay: 'night', minutes: null, personalized: true, feeling: 'sad', energy: 'low' });
  assert.deepEqual(decodeContext('v1|tod=night|t=10|f=sad|c=0'), { timeOfDay: 'night', minutes: 10, personalized: false }, 'tampered non-consented code exposes no feeling');
  for (const bad of [null, '', 'v2|tod=night', 'x'.repeat(300)]) assert.equal(decodeContext(bad).personalized, false);
  assert.ok(!/distress/.test(basic + full));
});

// Fake Prisma recording every model accessed, to prove consent gating.
function fakeDb({ consent = false, prefs = null } = {}) {
  const touched = [], created = [];
  const model = (name, impl) => new Proxy({}, { get: (_t, op) => async (...args) => { touched.push(`${name}.${op}`); return impl(op, ...args); } });
  const db = {
    userConsent: model('userConsent', () => consent ? { purpose: 'personalized_recommendations', granted: true, noticeVersion: 'wellbeing-v1', recordedAt: new Date() } : null),
    userPreference: model('userPreference', () => prefs),
    contentItem: model('contentItem', () => published.map(i => ({ id: i.id, title: i.title, contentType: i.type, durationSeconds: i.durationSeconds, needTags: i.needTags,
      mediaAsset: { storageProvider: 'static_web', objectKey: i.audio.path, visibility: 'public' }, imageAsset: { storageProvider: 'static_web', objectKey: i.image.path, visibility: 'public' } }))),
    activityFeedback: model('activityFeedback', () => []), activitySession: model('activitySession', () => []), moodCheckin: model('moodCheckin', () => null),
    recommendationRun: model('recommendationRun', (op, args) => { created.push(args.data); return { id: '00000000-0000-4000-8000-0000000000aa', createdAt: new Date() }; })
  };
  return { db, touched, created };
}
const withMedia = async fn => { const saved = process.env.PUBLIC_MEDIA_BASE_URL; process.env.PUBLIC_MEDIA_BASE_URL = 'https://site.invalid/media/'; try { return await fn(); } finally { if (saved === undefined) delete process.env.PUBLIC_MEDIA_BASE_URL; else process.env.PUBLIC_MEDIA_BASE_URL = saved; } };

test('consent gating: without consent NO history table is queried and nothing personal is stored', async () => withMedia(async () => {
  const { db, touched, created } = fakeDb({ consent: false });
  // No preference row → the request timezone is used (D5); without it the run would be in UTC.
  const data = await createRecommendationRun(db, 'u1', parseRecommendationInput({ feeling: 'anxious', minutes: 10, energy: 'low', timezone: 'Asia/Kolkata' }), { now: IST_22 });
  for (const history of ['activityFeedback', 'activitySession', 'moodCheckin']) assert.ok(!touched.some(t => t.startsWith(history)), `${history} queried without consent`);
  assert.equal(data.personalized, false); assert.equal(data.items.length, 3); assert.equal(data.support, null);
  assert.equal(created[0].contextCode, 'v1|tod=late_evening|t=10|c=0');
  assert.equal(created[0].moodCheckinId, null); assert.equal(created[0].rulesVersion, RULES_VERSION);
  assert.ok(!JSON.stringify(created).includes('anxious') && !JSON.stringify(created).includes('low'));
}));

test('consent granted: history is read, feeling/energy stored in context_code; distress never stored', async () => withMedia(async () => {
  const { db, touched, created } = fakeDb({ consent: true, prefs: { preferredActivityTypes: ['breathing'], timezone: 'Asia/Kolkata' } });
  const data = await createRecommendationRun(db, 'u1', parseRecommendationInput({ feeling: 'overwhelmed', energy: 'high', distress: true }), { now: IST_22 });
  for (const history of ['activityFeedback', 'activitySession', 'moodCheckin']) assert.ok(touched.some(t => t.startsWith(history)), `${history} not read with consent`);
  assert.equal(data.personalized, true);
  assert.equal(created[0].contextCode, 'v1|tod=late_evening|t=none|f=none|e=high|c=1');
  assert.deepEqual(Object.keys(data.support).sort(), ['body', 'contacts', 'title']);
  assert.ok(!/reviewStatus|PENDING_SAFETY_REVIEW/.test(JSON.stringify(data)), 'internal review marker never sent');
  assert.ok(!JSON.stringify(created).includes('distress'));
}));

test('distress without feeling via service: support first, grounding items, empty catalog → emptyReason', async () => withMedia(async () => {
  const { db } = fakeDb();
  const data = await createRecommendationRun(db, 'u1', parseRecommendationInput({ distress: true }), { now: IST_22 });
  assert.ok(data.support); assert.ok(data.items.every(i => ['breathing', 'meditation'].includes(i.type)));
  assert.ok(data.items.every(i => /steady|quiet/.test(i.reason)));
  const empty = fakeDb(); empty.db.contentItem = { findMany: async () => [] };
  const none = await createRecommendationRun(empty.db, 'u1', parseRecommendationInput({ feeling: 'calm' }), { now: IST_22 });
  assert.deepEqual([none.items, none.emptyReason], [[], 'NO_MATCHING_ACTIVITY']);
}));

test('input validation: exact keys and allowlisted values', () => {
  for (const bad of [null, [], { feeling: 'joyful' }, { feeling: 'calm', extra: 1 }, { feeling: 'calm', energy: 'max' }, { feeling: 'calm', minutes: 15 }, { feeling: 'calm', minutes: '10' },
    { feeling: 'calm', distress: 'yes' }, { feeling: 'calm', timezone: 'Mars/Base' }, { feeling: 'calm', userId: 'x' }]) assert.equal(parseRecommendationInput(bad), null, JSON.stringify(bad));
  assert.deepEqual(parseRecommendationInput({ feeling: 'calm', energy: 'medium', minutes: 20, timezone: 'Europe/London' }), { feeling: 'calm', energy: 'medium', minutes: 20, distress: false, timezone: 'Europe/London' });
});

test('retention purge: 30 days without consent, 180 days with consent', async () => {
  let sql;
  const n = await purgeRecommendationRuns({ $executeRaw: async q => { sql = q; return 4; } }, { now: new Date('2026-11-29T00:00:00Z') });
  assert.equal(n, 4);
  assert.match(sql.sql, /DELETE FROM recommendation_runs/); assert.match(sql.sql, /NOT LIKE '%\|c=1'/);
  assert.doesNotMatch(sql.sql, /user_id/, 'production purge is unscoped');
  assert.deepEqual(sql.values.map(v => v.toISOString().slice(0, 10)), ['2026-06-02', '2026-10-30']);
  await purgeRecommendationRuns({ $executeRaw: async q => { sql = q; return 0; } }, { now: new Date('2026-11-29T00:00:00Z'), userIds: ['a'] });
  assert.match(sql.sql, /user_id = ANY/); assert.deepEqual(sql.values.at(-1), ['a']);
});

test('routes: validation before any database access; DELETE rejects a body', async () => {
  let touched = 0; const db = new Proxy({}, { get: () => { touched++; return new Proxy({}, { get: () => async () => { throw new Error('no db'); } }); } });
  const app = express(), router = express.Router(); app.use(express.json()); app.use((req, _r, n) => { req.userId = 'u1'; n(); });
  mountRecommendations(router, db, { secret: 'synthetic-secret', log: { info() {} } }); app.use(router);
  for (const body of [{}, { feeling: 'joyful' }, { feeling: 'calm', sneaky: true }]) assert.equal((await request(app).post('/recommendations').send(body)).status, 400);
  assert.equal((await request(app).post('/recommendations/not-a-uuid/selection').send({ position: 1 })).status, 400);
  assert.equal((await request(app).post('/recommendations/00000000-0000-4000-8000-000000000001/selection').send({ position: 4 })).status, 400);
  assert.equal((await request(app).get('/recommendations').query({ limit: '99' })).status, 400);
  assert.equal((await request(app).get('/recommendations').query({ cursor: 'forged.sig' })).status, 400);
  assert.equal((await request(app).delete('/recommendations').send({ all: true })).status, 400);
  assert.equal(touched, 0, 'no database access for rejected requests');
});

for (const [label, input, expected] of [
  ['flag', { distress: true }, true],
  ['feeling', { feeling: 'overwhelmed' }, true],
  ['both', { distress: true, feeling: 'overwhelmed' }, true],
  ['neither', { feeling: 'calm' }, false]
]) test('combined recommendation safety: ' + label, async () => {
  await withMedia(async () => {
    const {db, created} = fakeDb({ consent: true });
    const data = await createRecommendationRun(db, 'u1', parseRecommendationInput(input), { now: IST_22 });
    assert.equal(Boolean(data.support), expected);
    assert.ok(data.items.length > 0);
    assert.ok(Object.keys(data).indexOf('support') < Object.keys(data).indexOf('items'));
    for (const item of data.items) {
      assert.ok(item.durationSeconds >= 60 && item.reason);
      assert.equal(item.reasonCodes.includes('grounding'), expected);
      if (expected) {
        assert.ok(['breathing','meditation'].includes(item.type));
        assert.match(item.reason, /^A short, (steady breathing guide|quiet pause)/);
      }
    }
    assert.doesNotMatch(JSON.stringify(created), /distress|overwhelmed|grounding/);
  });
});
