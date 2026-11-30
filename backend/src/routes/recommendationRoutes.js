// Phase 3-1 API (docs/PHASE_3_PLAN.md §7), mounted inside the authenticated /api/me router.
//   POST   /recommendations                  create a run (up to 3 items)
//   GET    /recommendations?limit&cursor      recent runs, newest first (signed keyset cursor)
//   DELETE /recommendations                  "Clear suggestion history" (runs + items; sessions remain)
//   POST   /recommendations/:runId/selection  { position } → session created + linked (one transaction)
import rateLimit from 'express-rate-limit';
import { Prisma } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'node:crypto';
import safeLog from '../utils/logger.js';
import { RULES_VERSION } from '../recommendations/engine.js';
import { parseRecommendationInput, createRecommendationRun, deleteRecommendationHistory, selectRecommendation, runSelect, shapeRun } from '../recommendations/service.js';

const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const exact = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k => keys.includes(k));
const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
const bad = res => fail(res, 400, 'INVALID_REQUEST', 'Invalid request');
const missing = res => fail(res, 404, 'NOT_FOUND', 'Not found');
const conflict = res => fail(res, 409, 'CONFLICT', 'State conflict');
const outage = res => { res.set('Retry-After', '5'); return fail(res, 503, 'SERVICE_UNAVAILABLE', 'Service temporarily unavailable'); };
const sign = (value, key) => { const p = Buffer.from(JSON.stringify(value)).toString('base64url'); return `${p}.${createHmac('sha256', key).update('recommendation-cursor:').update(p).digest('base64url')}`; };
const read = (value, key) => {
  if (typeof value !== 'string' || value.length > 2048) throw Error();
  const [p, s, ...rest] = value.split('.'); if (!p || !s || rest.length) throw Error();
  const a = Buffer.from(s, 'base64url'), b = createHmac('sha256', key).update('recommendation-cursor:').update(p).digest();
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw Error();
  return JSON.parse(Buffer.from(p, 'base64url'));
};

export function mountRecommendations(router, db, { secret = process.env.API_JWT_SECRET, clock = () => new Date(), log = safeLog } = {}) {
  const limit = (windowMs, max) => rateLimit({ windowMs, limit: max, standardHeaders: true, legacyHeaders: false, keyGenerator: req => req.userId,
    handler: (_req, res) => { res.set('Retry-After', String(Math.ceil(windowMs / 1000))); fail(res, 429, 'RATE_LIMITED', 'Too many requests'); } });
  const createLimits = [limit(60_000, 5), limit(3_600_000, 30)];

  router.post('/recommendations', ...createLimits, async (req, res) => {
    const input = parseRecommendationInput(req.body);
    if (!input) return bad(res);
    try {
      const data = await createRecommendationRun(db, req.userId, input, { now: clock() });
      log.info({ event: 'recommendation run created', rulesVersion: RULES_VERSION, itemCount: data.items.length, personalized: data.personalized, requestId: req.id });
      return res.status(201).json({ data });
    } catch { return outage(res); }
  });

  router.get('/recommendations', limit(60_000, 30), async (req, res) => {
    if (!secret || !exact(req.query, ['limit', 'cursor'])) return bad(res);
    if (req.query.limit !== undefined && (typeof req.query.limit !== 'string' || !/^\d{1,2}$/.test(req.query.limit))) return bad(res);
    const take = req.query.limit === undefined ? 10 : Number(req.query.limit);
    if (take < 1 || take > 20) return bad(res);
    let seek = Prisma.empty;
    if (req.query.cursor !== undefined) {
      try {
        const c = read(req.query.cursor, secret);
        if (c.user !== req.userId || !uuid(c.id) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(c.time)) throw Error();
        seek = Prisma.sql`AND (created_at, id) < (${c.time}::timestamptz, ${c.id})`;
      } catch { return bad(res); }
    }
    try {
      const keys = await db.$queryRaw(Prisma.sql`SELECT id, to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorTime"
        FROM recommendation_runs WHERE user_id=${req.userId} ${seek} ORDER BY created_at DESC, id DESC LIMIT ${take + 1}`);
      const more = keys.length > take; if (more) keys.pop();
      const rows = keys.length ? await db.recommendationRun.findMany({ where: { userId: req.userId, id: { in: keys.map(k => k.id) } }, select: runSelect }) : [];
      const byId = new Map(rows.map(r => [r.id, r]));
      const last = keys.at(-1);
      return res.json({ data: keys.map(k => shapeRun(byId.get(k.id))), nextCursor: more ? sign({ user: req.userId, id: last.id, time: last.cursorTime }, secret) : null });
    } catch { return outage(res); }
  });

  router.delete('/recommendations', limit(3_600_000, 5), async (req, res) => {
    if (req.body && Object.keys(req.body).length) return bad(res);
    try {
      await deleteRecommendationHistory(db, req.userId);
      log.info({ event: 'recommendation history cleared', requestId: req.id });
      return res.status(204).end();
    } catch { return outage(res); }
  });

  router.post('/recommendations/:runId/selection', limit(60_000, 30), async (req, res) => {
    const b = req.body;
    if (!uuid(req.params.runId) || !exact(b, ['position']) || !Number.isInteger(b.position) || b.position < 1 || b.position > 3) return bad(res);
    try {
      const result = await selectRecommendation(db, req.userId, req.params.runId, b.position, { now: clock() });
      if (result.error === 'NOT_FOUND') return missing(res);
      if (result.error === 'CONFLICT') return conflict(res);
      if (result.status === 201) log.info({ event: 'recommendation selected', rulesVersion: RULES_VERSION, position: b.position, requestId: req.id });
      return res.status(result.status).json({ data: { session: result.session } });
    } catch { return outage(res); }
  });
}
