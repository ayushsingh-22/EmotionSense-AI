// Phase 3-1: rule-based recommendation engine V1 (docs/PHASE_3_PLAN.md §4).
// Pure functions only: no I/O, no randomness. `now` is injected, so the same
// inputs (including the date) always give the same output.
import { createHash } from 'node:crypto';

export const RULES_VERSION = 'rules-v1';
export const MOODS = Object.freeze(['calm', 'happy', 'sad', 'anxious', 'angry', 'tired', 'stressed', 'neutral', 'hopeful', 'overwhelmed']);
export const ENERGY = Object.freeze(['low', 'medium', 'high']);
export const MINUTES = Object.freeze([5, 10, 20]);
export const MIN_RECOMMENDABLE_SECONDS = 60; // shorter items (e.g. Gentle Chime) stay Library-only
export const MAX_ITEMS = 3;

export const FEELING_NEEDS = Object.freeze({
  anxious: { anxiety: 1.0, stress: 0.6, relax: 0.4 },
  stressed: { stress: 1.0, relax: 0.6, anxiety: 0.4 },
  overwhelmed: { stress: 1.0, anxiety: 0.8, relax: 0.6 },
  angry: { stress: 1.0, relax: 0.6 },
  sad: { relax: 0.8, mindfulness: 0.6, sleep: 0.3 },
  tired: { sleep: 0.8, relax: 0.6 },
  calm: { mindfulness: 1.0, focus: 0.6 },
  happy: { mindfulness: 0.8, focus: 0.6 },
  hopeful: { mindfulness: 0.8, focus: 0.6 },
  neutral: { focus: 0.6, mindfulness: 0.6, relax: 0.4 }
});
// Distress without a stated feeling ranks like "overwhelmed".
const DISTRESS_NEEDS = FEELING_NEEDS.overwhelmed;

export const TYPE_TIME_FIT = Object.freeze({
  sleep: { morning: 0.1, afternoon: 0.2, evening: 0.6, late_evening: 1.0, night: 1.0 },
  breathing: { morning: 1.0, afternoon: 0.8, evening: 0.8, late_evening: 0.8, night: 0.8 },
  meditation: { morning: 1.0, afternoon: 0.8, evening: 0.8, late_evening: 0.6, night: 0.5 },
  audio: { morning: 0.6, afternoon: 0.6, evening: 0.6, late_evening: 0.6, night: 0.6 }
});
const WEIGHTS = Object.freeze({
  personalized: { N: 0.40, T: 0.20, D: 0.15, P: 0.10, F: 0.15, R: 0.25 },
  basic: { N: 0.45, T: 0.25, D: 0.15, P: 0.15 }
});
const DIVERSITY_PENALTY = 0.15;
const DISTRESS_TYPES = new Set(['breathing', 'meditation']);
const EPS = 1e-9;

/** Local hour and date (YYYY-MM-DD) in an IANA timezone; UTC on any invalid zone. */
export function localParts(now, timeZone) {
  let tz = 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone }).format(now); tz = timeZone || 'UTC'; } catch { tz = 'UTC'; }
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(p => [p.type, p.value]));
  return { hour: Number(parts.hour), date: `${parts.year}-${parts.month}-${parts.day}`, timeZone: tz };
}
export function timeOfDay(hour) {
  if (hour >= 5 && hour <= 11) return 'morning';
  if (hour >= 12 && hour <= 16) return 'afternoon';
  if (hour >= 17 && hour <= 20) return 'evening';
  if (hour >= 21 && hour <= 23) return 'late_evening';
  return 'night';
}
/** Daily rotation tie-break: stable within a local day, different across days. Uses no history. */
export const rotationKey = (userId, localDate, contentItemId) => createHash('sha256').update(`${userId}|${localDate}|${contentItemId}`).digest('hex');

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round4 = x => Math.round(x * 10000) / 10000;

/** Feedback history F in (-1,1): decayed, shrunk towards 0 with a +2 prior. */
export function feedbackScore(feedback, contentItemId, type, now, { windowDays = 90, halfLifeDays = 30 } = {}) {
  const value = { better: 1, same: 0, worse: -1 };
  const agg = match => {
    let num = 0, den = 0, count = 0;
    for (const f of feedback) {
      if (!match(f) || !(f.helpfulness in value)) continue;
      const age = (now - new Date(f.submittedAt)) / 86400000;
      if (age < 0 || age > windowDays) continue;
      const w = 0.5 ** (age / halfLifeDays);
      num += w * value[f.helpfulness]; den += w; count++;
    }
    return { score: num / (den + 2), count };
  };
  const item = agg(f => f.contentItemId === contentItemId);
  const byType = agg(f => f.type === type);
  return { F: clamp(0.7 * item.score + 0.3 * byType.score, -1, 1), itemScore: item.score, itemCount: item.count };
}
/** Repeat penalty R from recent session starts. */
export function repeatPenalty(sessions, contentItemId, now) {
  let r = 0;
  for (const s of sessions) {
    if (s.contentItemId !== contentItemId) continue;
    const hours = (now - new Date(s.startedAt)) / 3600000;
    if (hours < 0) continue;
    r = Math.max(r, hours < 24 ? 1 : hours < 72 ? 0.5 : hours < 168 ? 0.2 : 0);
  }
  return r;
}

/**
 * @param input  { feeling?, energy?, minutes?, distress? } (already validated)
 * @param ctx    { now, userId, timeZone, catalog: [{id,title,type,durationSeconds,needTags,hasAudio,imageUrl}],
 *                 activityTypes: string[], personalized: boolean, feedback?: [], sessions?: [] }
 * @returns { timeOfDay, localDate, items: [{ contentItemId, position, score, reasonCodes, item, parts }] }
 */
export function recommend(input, ctx) {
  const { hour, date } = localParts(ctx.now, ctx.timeZone);
  const tod = timeOfDay(hour);
  const distress = input.distress === true;
  const needs = input.feeling ? FEELING_NEEDS[input.feeling] : DISTRESS_NEEDS;
  const prefs = Array.isArray(ctx.activityTypes) ? ctx.activityTypes : [];
  const personalized = ctx.personalized === true;
  const w = personalized ? WEIGHTS.personalized : WEIGHTS.basic;

  const scored = [];
  for (const item of ctx.catalog) {
    if (!item.hasAudio || !Number.isInteger(item.durationSeconds) || item.durationSeconds < MIN_RECOMMENDABLE_SECONDS) continue;
    if (distress && !DISTRESS_TYPES.has(item.type)) continue;
    const minutes = item.durationSeconds / 60;
    let D;
    if (input.minutes == null) D = minutes <= 20 ? 1 : 0.7;
    else if (minutes <= input.minutes) D = 1;
    else if (minutes <= 2 * input.minutes) D = 0.4;
    else continue; // too long for the time available
    const N = Math.max(0, ...(item.needTags || []).map(t => needs[t] ?? 0));
    let T = TYPE_TIME_FIT[item.type]?.[tod] ?? 0.5;
    if (input.energy === 'low' && (item.type === 'sleep' || item.type === 'meditation')) T += 0.1;
    if (input.energy === 'high' && item.type === 'breathing') T += 0.1;
    T = Math.min(1, T);
    const P = prefs.length === 0 ? 0.5 : prefs.includes(item.type) ? 1 : 0;
    let S, F = 0, R = 0, fb = { itemScore: 0, itemCount: 0 };
    if (personalized) {
      fb = feedbackScore(ctx.feedback || [], item.id, item.type, ctx.now); F = fb.F;
      R = repeatPenalty(ctx.sessions || [], item.id, ctx.now);
      S = w.N * N + w.T * T + w.D * D + w.P * P + w.F * (F + 1) / 2 - w.R * R;
    } else S = w.N * N + w.T * T + w.D * D + w.P * P;
    scored.push({ item, N, T, D, P, F, R, S, fb, minutes, key: rotationKey(ctx.userId, date, item.id), fill: N <= 0 });
  }

  // Primary pool: need match > 0; fill (gentle_default) from the rest ranked by 0.6T + 0.4D.
  const primary = scored.filter(c => !c.fill);
  const fill = scored.filter(c => c.fill).map(c => ({ ...c, S: 0.6 * c.T + 0.4 * c.D }));
  const order = (a, b) => (Math.abs(b.adj - a.adj) > EPS ? b.adj - a.adj : a.minutes !== b.minutes ? a.minutes - b.minutes : a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  const picks = [];
  for (const pool of [primary, fill]) {
    const remaining = [...pool];
    while (picks.length < MAX_ITEMS && remaining.length) {
      for (const c of remaining) c.adj = c.S - DIVERSITY_PENALTY * picks.filter(p => p.item.type === c.item.type).length;
      remaining.sort(order);
      picks.push(remaining.shift());
    }
  }
  return {
    timeOfDay: tod, localDate: date, personalized,
    items: picks.map((c, i) => ({
      contentItemId: c.item.id, position: i + 1, score: round4(clamp(c.S, 0, 1)), item: c.item,
      reasonCodes: reasonCodesFor(c, { input, distress, personalized, prefs }),
      parts: { N: c.N, T: c.T, D: c.D, P: c.P, F: c.F, R: c.R }
    }))
  };
}

// Up to two strongest contributing reasons (docs §5). Negative history is never a reason.
function reasonCodesFor(c, { input, distress, personalized, prefs }) {
  if (distress) return c.fill ? ['grounding'] : ['grounding', ...(c.T >= 0.8 ? ['time_of_day'] : [])].slice(0, 2);
  if (c.fill) return ['gentle_default'];
  const options = [];
  if (input.feeling && c.N > 0) options.push(['feeling_match', 0.45 * c.N + 1]); // feeling leads when it matched
  if (personalized && c.fb.itemScore >= 0.3 && c.fb.itemCount >= 2) options.push(['helped_before', 0.15 * c.fb.itemScore + 0.5]);
  if (c.T >= 0.8) options.push(['time_of_day', 0.25 * c.T]);
  if (input.minutes != null && c.D === 1) options.push(['fits_time', 0.15 * c.D]);
  if (prefs.length && c.P === 1) options.push(['preference', 0.15 * c.P]);
  options.sort((a, b) => b[1] - a[1]);
  return options.slice(0, 2).map(o => o[0]);
}
