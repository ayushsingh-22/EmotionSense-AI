// Phase 3-1 recommendations against the DEVELOPMENT Neon branch only (guarded).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import prisma from '../src/lib/prisma.js';
import { assertSafeTestDatabase } from './devDbGuard.js';
import { cleanAndAssertNoLeftovers } from './syntheticCleanup.js';
import { createAuthServices } from '../src/auth/index.js';
import { createFakeEmail } from '../src/auth/emailService.js';
import { createBackendAuthRouter } from '../src/routes/backendAuthRoutes.js';
import { mountRecommendations } from '../src/routes/recommendationRoutes.js';
import { purgeRecommendationRuns } from '../src/recommendations/service.js';
import { buildUserExport } from '../src/wellbeing/dataExport.js';

const prefix = 'reco-test-', suffix = '@example.invalid';
let ready = false, a, b, tokenA, tokenB;
const services = createAuthServices({ prisma }); services.email = createFakeEmail();
const auth = createBackendAuthRouter({ prisma, services });
const savedMedia = process.env.PUBLIC_MEDIA_BASE_URL;
// Fresh router per call site so the per-user create limit (5/min) never interferes between tests.
const appFresh = () => { const app = express(), r = express.Router(); app.use(express.json()); mountRecommendations(r, prisma, { log: { info() {} } }); app.use('/api/me', auth.auth, r); return app; };
const as = (app, token) => ({ post: (p, body) => request(app).post(p).set('Authorization', `Bearer ${token}`).send(body), get: (p, q) => request(app).get(p).query(q || {}).set('Authorization', `Bearer ${token}`), del: p => request(app).delete(p).set('Authorization', `Bearer ${token}`) });
const consent = (userId, granted) => prisma.$executeRaw`INSERT INTO user_consents (id,user_id,purpose,notice_version,granted,source,recorded_at)
  SELECT gen_random_uuid()::text, ${userId}, 'personalized_recommendations', 'wellbeing-v1', ${granted}, 'in_app', GREATEST(clock_timestamp(), COALESCE(MAX(recorded_at) + interval '1 microsecond', clock_timestamp()))
  FROM user_consents WHERE user_id=${userId} AND purpose='personalized_recommendations'`;

before(async () => {
  await assertSafeTestDatabase(prisma); ready = true;
  process.env.PUBLIC_MEDIA_BASE_URL = 'https://site.invalid/media/';
  a = await prisma.user.create({ data: { email: prefix + randomUUID() + suffix, passwordHash: '!' } });
  b = await prisma.user.create({ data: { email: prefix + randomUUID() + suffix, passwordHash: '!' } });
  tokenA = (await services.sessions.create({ userId: a.id })).accessToken;
  tokenB = (await services.sessions.create({ userId: b.id })).accessToken;
  const published = await prisma.contentItem.count({ where: { status: 'published', durationSeconds: { gte: 60 } } });
  assert.ok(published >= 3, 'development catalog must have at least 3 recommendable published items');
});
after(async () => {
  try { if (ready) await cleanAndAssertNoLeftovers(prisma, [prefix], 'RECO'); }
  finally { if (savedMedia === undefined) delete process.env.PUBLIC_MEDIA_BASE_URL; else process.env.PUBLIC_MEDIA_BASE_URL = savedMedia; await prisma.$disconnect(); }
});

test('create without consent stores no feeling; ownership: other users cannot see, select or clear it', async () => {
  const app = appFresh(), A = as(app, tokenA), B = as(app, tokenB);
  const r = await A.post('/api/me/recommendations', { feeling: 'anxious', minutes: 10, timezone: 'Asia/Kolkata' });
  assert.equal(r.status, 201); assert.equal(r.body.data.personalized, false); assert.ok(r.body.data.items.length >= 1 && r.body.data.items.length <= 3);
  assert.ok(r.body.data.items.every(i => i.durationSeconds >= 60 && i.reason && !('score' in i)));
  const stored = await prisma.recommendationRun.findUnique({ where: { id: r.body.data.runId }, select: { userId: true, contextCode: true, moodCheckinId: true } });
  assert.equal(stored.userId, a.id); assert.match(stored.contextCode, /\|c=0$/); assert.ok(!stored.contextCode.includes('anxious'));
  assert.equal((await B.get('/api/me/recommendations')).body.data.length, 0, 'B sees none of A\'s runs');
  assert.equal((await B.post(`/api/me/recommendations/${r.body.data.runId}/selection`, { position: 1 })).status, 404);
  assert.equal((await B.del('/api/me/recommendations')).status, 204);
  assert.equal(await prisma.recommendationRun.count({ where: { id: r.body.data.runId } }), 1, 'B clearing history did not touch A');
  const listed = await A.get('/api/me/recommendations', { limit: '1' });
  assert.equal(listed.body.data[0].id, r.body.data.runId); assert.deepEqual(Object.keys(listed.body.data[0].context).sort(), ['minutes', 'timeOfDay']);
});

test('distress without feeling: support block above items, grounding only, nothing about distress stored', async () => {
  const r = await as(appFresh(), tokenA).post('/api/me/recommendations', { distress: true });
  assert.equal(r.status, 201); assert.deepEqual(Object.keys(r.body.data.support).sort(), ['body', 'contacts', 'title']);
  assert.ok(!/reviewStatus|PENDING_SAFETY_REVIEW/.test(JSON.stringify(r.body)), 'internal review marker never in the API response');
  assert.ok(r.body.data.items.every(i => ['breathing', 'meditation'].includes(i.type)));
  const stored = await prisma.recommendationRun.findUnique({ where: { id: r.body.data.runId }, select: { contextCode: true } });
  assert.ok(!/distress|overwhelmed/.test(stored.contextCode));
  assert.equal((await as(appFresh(), tokenA).post('/api/me/recommendations', {})).status, 400, 'feeling required without distress');
});

test('selection: 201 creates and links a session; same position repeats 200; other position, finished or expired → 409', async () => {
  const app = appFresh(), A = as(app, tokenA);
  const run = (await A.post('/api/me/recommendations', { feeling: 'stressed' })).body.data;
  assert.ok(run.items.length >= 2);
  const first = await A.post(`/api/me/recommendations/${run.runId}/selection`, { position: 1 });
  assert.equal(first.status, 201); const sid = first.body.data.session.id;
  assert.equal(first.body.data.session.contentItemId, run.items[0].contentItemId); assert.equal(first.body.data.session.status, 'started');
  const item = await prisma.recommendationItem.findFirst({ where: { recommendationRunId: run.runId, position: 1 }, select: { activitySessionId: true, selectedAt: true } });
  assert.equal(item.activitySessionId, sid); assert.ok(item.selectedAt);
  const again = await A.post(`/api/me/recommendations/${run.runId}/selection`, { position: 1 });
  assert.deepEqual([again.status, again.body.data.session.id], [200, sid], 'idempotent repeat');
  assert.equal((await A.post(`/api/me/recommendations/${run.runId}/selection`, { position: 2 })).status, 409);
  // Parallel repeats of the same position never create a second session (run row is locked).
  const parallel = await Promise.all([1, 2, 3].map(() => A.post(`/api/me/recommendations/${run.runId}/selection`, { position: 1 })));
  assert.ok(parallel.every(p => p.status === 200 && p.body.data.session.id === sid));
  assert.equal(await prisma.activitySession.count({ where: { userId: a.id, contentItemId: run.items[0].contentItemId, id: { not: sid }, startedAt: { gte: new Date(Date.now() - 60000) } } }), 0);
  await prisma.activitySession.update({ where: { id: sid }, data: { status: 'completed', completedAt: new Date() } });
  assert.equal((await A.post(`/api/me/recommendations/${run.runId}/selection`, { position: 1 })).status, 409, 'finished session is not reused');
  const stale = (await A.post('/api/me/recommendations', { feeling: 'calm' })).body.data;
  await prisma.$executeRaw`UPDATE recommendation_runs SET created_at = created_at - interval '25 hours' WHERE id=${stale.runId}`;
  assert.equal((await A.post(`/api/me/recommendations/${stale.runId}/selection`, { position: 1 })).status, 409, 'older than 24 h');
  assert.equal((await A.post(`/api/me/recommendations/${randomUUID()}/selection`, { position: 1 })).status, 404);
});

test('deleting the linked activity session sets the link to NULL; the selection record remains', async () => {
  const A = as(appFresh(), tokenA);
  const run = (await A.post('/api/me/recommendations', { feeling: 'tired' })).body.data;
  const sid = (await A.post(`/api/me/recommendations/${run.runId}/selection`, { position: 1 })).body.data.session.id;
  await prisma.activitySession.delete({ where: { id: sid } });
  const item = await prisma.recommendationItem.findFirst({ where: { recommendationRunId: run.runId, position: 1 }, select: { activitySessionId: true, selectedAt: true } });
  assert.equal(item.activitySessionId, null); assert.ok(item.selectedAt);
});

test('consent: granted → feeling stored and history used; withdrawn → next run is basic again', async () => {
  const app = appFresh(), A = as(app, tokenA);
  await prisma.moodCheckin.create({ data: { userId: a.id, moodLabel: 'anxious' } });
  await consent(a.id, true);
  const on = (await A.post('/api/me/recommendations', { feeling: 'anxious', energy: 'low' })).body.data;
  assert.equal(on.personalized, true);
  const storedOn = await prisma.recommendationRun.findUnique({ where: { id: on.runId }, select: { contextCode: true, moodCheckinId: true } });
  assert.match(storedOn.contextCode, /\|f=anxious\|e=low\|c=1$/); assert.ok(storedOn.moodCheckinId, 'recent check-in linked with consent');
  await consent(a.id, false);
  const off = (await A.post('/api/me/recommendations', { feeling: 'anxious', energy: 'low' })).body.data;
  assert.equal(off.personalized, false);
  const storedOff = await prisma.recommendationRun.findUnique({ where: { id: off.runId }, select: { contextCode: true, moodCheckinId: true } });
  assert.match(storedOff.contextCode, /\|c=0$/); assert.equal(storedOff.moodCheckinId, null); assert.ok(!storedOff.contextCode.includes('anxious'));
});

test('export: decoded context (feeling only for consented runs) and activity session link; clearing history empties it, sessions remain', async () => {
  const exp = await buildUserExport(prisma, a.id);
  const recs = exp.document.recommendations;
  assert.ok(recs.length >= 3);
  assert.ok(recs.every(r => !('contextCode' in r)));
  assert.ok(recs.filter(r => !r.personalized).every(r => !('feeling' in r.context)));
  assert.ok(recs.some(r => r.personalized && r.context.feeling === 'anxious'));
  assert.ok(recs.some(r => r.items.some(i => i.activitySessionId)));
  const sessionsBefore = await prisma.activitySession.count({ where: { userId: a.id } });
  assert.equal((await as(appFresh(), tokenA).del('/api/me/recommendations')).status, 204);
  assert.equal(await prisma.recommendationRun.count({ where: { userId: a.id } }), 0);
  assert.equal(await prisma.activitySession.count({ where: { userId: a.id } }), sessionsBefore, 'activity sessions remain');
  assert.deepEqual((await buildUserExport(prisma, a.id)).document.recommendations, []);
});

test('retention purge (scoped to this test\'s users): basic > 30 days and personalised > 180 days removed only', async () => {
  const mk = (code, days) => prisma.recommendationRun.create({ data: { userId: b.id, rulesVersion: 'rules-v1', contextCode: code, createdAt: new Date(Date.now() - days * 86400000) }, select: { id: true } });
  const basicOld = await mk('v1|tod=night|t=none|c=0', 31), basicNew = await mk('v1|tod=night|t=none|c=0', 29);
  const fullMid = await mk('v1|tod=night|t=none|f=sad|e=none|c=1', 100), fullOld = await mk('v1|tod=night|t=none|f=sad|e=none|c=1', 181);
  const nullOld = await mk(null, 31);
  const n = await purgeRecommendationRuns(prisma, { userIds: [b.id] });
  assert.equal(n, 3);
  const left = new Set((await prisma.recommendationRun.findMany({ where: { userId: b.id }, select: { id: true } })).map(r => r.id));
  assert.deepEqual([basicOld, basicNew, fullMid, fullOld, nullOld].map(r => left.has(r.id)), [false, true, true, false, false]);
});

test('account deletion cascades runs and items', async () => {
  const extra = await prisma.user.create({ data: { email: prefix + randomUUID() + suffix, passwordHash: '!' } });
  const token = (await services.sessions.create({ userId: extra.id })).accessToken;
  const run = (await as(appFresh(), token).post('/api/me/recommendations', { feeling: 'sad' })).body.data;
  assert.ok(await prisma.recommendationItem.count({ where: { recommendationRunId: run.runId } }) > 0);
  await prisma.user.delete({ where: { id: extra.id } });
  assert.equal(await prisma.recommendationRun.count({ where: { id: run.runId } }), 0);
  assert.equal(await prisma.recommendationItem.count({ where: { recommendationRunId: run.runId } }), 0);
});

for (const [label, input, expected] of [
  ['flag', { distress: true }, true],
  ['feeling', { feeling: 'overwhelmed' }, true],
  ['both', { distress: true, feeling: 'overwhelmed' }, true],
  ['neither', { feeling: 'calm' }, false]
]) test('combined recommendation safety: ' + label, async () => {
  const response = await as(appFresh(), tokenA).post('/api/me/recommendations', input);
  assert.equal(response.status, 201);
  const data = response.body.data;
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
  const stored = await prisma.recommendationRun.findUnique({ where: { id: data.runId }, include: { items: true } });
  assert.doesNotMatch(JSON.stringify(stored), /distress|overwhelmed|grounding/);
});
