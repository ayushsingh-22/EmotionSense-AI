import { Prisma } from '@prisma/client';
// Recommendation orchestration: consent gating, data loading, storage, selection, purge.
// History (mood check-ins, sessions, feedback) is loaded ONLY when the user's current
// personalized_recommendations consent is granted (docs/PHASE_3_PLAN.md §3).
import { mediaUrl } from '../routes/catalogRoutes.js';
import { currentConsent } from '../wellbeing/consents.js';
import { recommend, RULES_VERSION, MOODS, ENERGY, MINUTES } from './engine.js';
import { reasonText, needsSupport, SUPPORT_BLOCK } from './reasons.js';
import { encodeContext, decodeContext } from './contextCode.js';

const DAY = 86400000;
export const RETENTION_DAYS = Object.freeze({ basic: 30, personalized: 180 });
export const SELECTION_WINDOW_MS = DAY;

const exactKeys = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k => keys.includes(k));
const validZone = z => { try { new Intl.DateTimeFormat('en', { timeZone: z }).format(); return true; } catch { return false; } };

/** Validate the POST body. Returns the normalised input or null (→ 400). */
export function parseRecommendationInput(body) {
  if (!exactKeys(body, ['feeling', 'energy', 'minutes', 'distress', 'timezone'])) return null;
  const { feeling, energy, minutes, distress, timezone } = body;
  if (distress !== undefined && typeof distress !== 'boolean') return null;
  if (feeling === undefined || feeling === null) { if (distress !== true) return null; } // feeling optional only with distress
  else if (!MOODS.includes(feeling)) return null;
  if (energy !== undefined && !ENERGY.includes(energy)) return null;
  if (minutes !== undefined && !MINUTES.includes(minutes)) return null;
  if (timezone !== undefined && (typeof timezone !== 'string' || timezone.length > 64 || !validZone(timezone))) return null;
  return { feeling: feeling ?? null, energy: energy ?? null, minutes: minutes ?? null, distress: distress === true, timezone: timezone ?? null };
}

async function loadCatalog(db) {
  const rows = await db.contentItem.findMany({
    where: { status: 'published' },
    select: { id: true, title: true, contentType: true, durationSeconds: true, needTags: true,
      mediaAsset: { select: { storageProvider: true, objectKey: true, visibility: true } },
      imageAsset: { select: { storageProvider: true, objectKey: true, visibility: true } } }
  });
  return rows.map(r => ({ id: r.id, title: r.title, type: r.contentType, durationSeconds: r.durationSeconds, needTags: r.needTags ?? [], hasAudio: !!mediaUrl(r.mediaAsset), imageUrl: mediaUrl(r.imageAsset) }));
}

/** History, loaded only after consent is confirmed. */
async function loadHistory(db, userId, now) {
  const [feedbackRows, sessions, mood] = await Promise.all([
    db.activityFeedback.findMany({ where: { submittedAt: { gte: new Date(now - 90 * DAY) }, activitySession: { userId } },
      select: { helpfulness: true, submittedAt: true, activitySession: { select: { contentItemId: true, contentItem: { select: { contentType: true } } } } } }),
    db.activitySession.findMany({ where: { userId, startedAt: { gte: new Date(now - 7 * DAY) } }, select: { contentItemId: true, startedAt: true } }),
    db.moodCheckin.findFirst({ where: { userId, createdAt: { gte: new Date(now - 3 * 3600000) } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true } })
  ]);
  const feedback = feedbackRows.map(f => ({ helpfulness: f.helpfulness, submittedAt: f.submittedAt, contentItemId: f.activitySession.contentItemId, type: f.activitySession.contentItem?.contentType }));
  return { feedback, sessions, moodCheckinId: mood?.id ?? null };
}

/** Create a run: returns the API `data` object. `now` is injectable for tests. */
export async function createRecommendationRun(db, userId, input, { now = new Date() } = {}) {
  const consent = await currentConsent(db, userId, 'personalized_recommendations');
  const personalized = consent?.granted === true;
  // Explicit preferences are settings, not history (D3): always allowed.
  const pref = await db.userPreference.findUnique({ where: { userId }, select: { preferredActivityTypes: true, timezone: true } });
  const timeZone = pref?.timezone || input.timezone || 'UTC';
  const catalog = await loadCatalog(db);
  const history = personalized ? await loadHistory(db, userId, now) : { feedback: [], sessions: [], moodCheckinId: null };
  const result = recommend(input, { now, userId, timeZone, catalog, activityTypes: pref?.preferredActivityTypes ?? [], personalized, feedback: history.feedback, sessions: history.sessions });
  const contextCode = encodeContext({ timeOfDay: result.timeOfDay, minutes: input.minutes, personalized, feeling: input.feeling, energy: input.energy });
  const run = await db.recommendationRun.create({
    data: { userId, moodCheckinId: personalized ? history.moodCheckinId : null, rulesVersion: RULES_VERSION, contextCode,
      items: { create: result.items.map(i => ({ contentItemId: i.contentItemId, position: i.position, score: i.score, reasonCode: i.reasonCodes.join('+') })) } },
    select: { id: true, createdAt: true }
  });
  const textCtx = { feeling: input.feeling, minutes: input.minutes, timeOfDay: result.timeOfDay };
  return {
    runId: run.id, rulesVersion: RULES_VERSION, personalized,
    support: needsSupport(input) ? { title: SUPPORT_BLOCK.title, body: [...SUPPORT_BLOCK.body], contacts: SUPPORT_BLOCK.contacts.map(c => ({ ...c })) } : null, // reviewStatus is internal only, never sent
    items: result.items.map(i => ({ position: i.position, contentItemId: i.contentItemId, title: i.item.title, type: i.item.type, durationSeconds: i.item.durationSeconds,
      imageUrl: i.item.imageUrl, hasAudio: i.item.hasAudio, reasonCodes: i.reasonCodes, reason: reasonText(i.reasonCodes, { ...textCtx, type: i.item.type }) })),
    emptyReason: result.items.length ? null : 'NO_MATCHING_ACTIVITY'
  };
}

const runSelect = { id: true, rulesVersion: true, contextCode: true, createdAt: true,
  items: { orderBy: { position: 'asc' }, select: { position: true, contentItemId: true, reasonCode: true, selectedAt: true, activitySessionId: true, contentItem: { select: { title: true, contentType: true, durationSeconds: true } } } } };
export function shapeRun(r) {
  const ctx = decodeContext(r.contextCode);
  const selected = r.items.find(i => i.selectedAt);
  return {
    id: r.id, rulesVersion: r.rulesVersion, createdAt: r.createdAt, personalized: ctx.personalized,
    // Feeling/energy exist only in consented runs (decodeContext enforces it).
    context: { timeOfDay: ctx.timeOfDay, minutes: ctx.minutes, ...(ctx.personalized ? { feeling: ctx.feeling, energy: ctx.energy } : {}) },
    selectedPosition: selected?.position ?? null,
    items: r.items.map(i => ({ position: i.position, contentItemId: i.contentItemId, title: i.contentItem?.title ?? null, type: i.contentItem?.contentType ?? null,
      durationSeconds: i.contentItem?.durationSeconds ?? null, reasonCodes: i.reasonCode ? i.reasonCode.split('+') : [], selectedAt: i.selectedAt, activitySessionId: i.activitySessionId }))
  };
}
export { runSelect };

export async function deleteRecommendationHistory(db, userId) {
  const r = await db.recommendationRun.deleteMany({ where: { userId } }); // items cascade; sessions remain
  return r.count;
}

/**
 * Select an item: in ONE transaction lock the run, create the activity session (published
 * content only) and link it. Returns { status: 201|200, session } or { error: 'NOT_FOUND'|'CONFLICT' }.
 */
export async function selectRecommendation(db, userId, runId, position, { now = new Date() } = {}) {
  return db.$transaction(async tx => {
    const locked = await tx.$queryRaw`SELECT id, created_at AS "createdAt" FROM recommendation_runs WHERE id=${runId} AND user_id=${userId} FOR UPDATE`;
    if (!locked.length) return { error: 'NOT_FOUND' };
    const items = await tx.recommendationItem.findMany({ where: { recommendationRunId: runId }, select: { id: true, position: true, contentItemId: true, selectedAt: true, activitySessionId: true } });
    const item = items.find(i => i.position === position);
    if (!item) return { error: 'NOT_FOUND' };
    const chosen = items.find(i => i.selectedAt);
    const sessionSelect = { id: true, contentItemId: true, status: true, startedAt: true, completedAt: true };
    if (chosen) {
      if (chosen.position !== position || !chosen.activitySessionId) return { error: 'CONFLICT' };
      const session = await tx.activitySession.findFirst({ where: { id: chosen.activitySessionId, userId }, select: sessionSelect });
      return session?.status === 'started' ? { status: 200, session } : { error: 'CONFLICT' };
    }
    if (now - new Date(locked[0].createdAt) > SELECTION_WINDOW_MS) return { error: 'CONFLICT' };
    const created = await tx.$queryRaw`INSERT INTO activity_sessions (user_id, content_item_id) SELECT ${userId}, id FROM content_items WHERE id=${item.contentItemId} AND status='published'
      RETURNING id, content_item_id AS "contentItemId", status, started_at AS "startedAt", completed_at AS "completedAt"`;
    if (!created.length) return { error: 'NOT_FOUND' };
    await tx.$executeRaw`UPDATE recommendation_items SET selected_at=clock_timestamp(), activity_session_id=${created[0].id} WHERE id=${item.id} AND selected_at IS NULL`;
    return { status: 201, session: created[0] };
  }, { maxWait: 10000, timeout: 15000 });
}

/**
 * Retention purge for the nightly job: runs without consent after 30 days, consented runs
 * after 180 days. Runs with an unreadable context are treated as non-consented (shorter).
 */
export async function purgeRecommendationRuns(db, { now = new Date(), userIds } = {}) {
  const basicCutoff = new Date(now - RETENTION_DAYS.basic * DAY), fullCutoff = new Date(now - RETENTION_DAYS.personalized * DAY);
  // `userIds` scopes the purge (integration tests on a shared development DB); production passes none.
  const scope = Array.isArray(userIds) ? Prisma.sql`AND user_id = ANY(${userIds})` : Prisma.empty;
  const count = await db.$executeRaw(Prisma.sql`DELETE FROM recommendation_runs
    WHERE ((created_at < ${fullCutoff})
       OR (created_at < ${basicCutoff} AND (context_code IS NULL OR context_code NOT LIKE '%|c=1'))) ${scope}`);
  return Number(count);
}
