// context_code encoder/decoder (docs/PHASE_3_PLAN.md §3).
//   without consent: v1|tod=<bucket>|t=<5|10|20|none>|c=0
//   with consent:    v1|tod=<bucket>|t=<...>|f=<feeling|none>|e=<energy|none>|c=1
// Distress is NEVER encoded. Feeling/energy are encoded ONLY when personalized.
import { MOODS, ENERGY, MINUTES } from './engine.js';

const TODS = ['morning', 'afternoon', 'evening', 'late_evening', 'night'];

export function encodeContext({ timeOfDay, minutes, personalized, feeling, energy }) {
  if (!TODS.includes(timeOfDay)) throw new Error('Invalid time of day');
  const parts = ['v1', `tod=${timeOfDay}`, `t=${MINUTES.includes(minutes) ? minutes : 'none'}`];
  if (personalized) parts.push(`f=${MOODS.includes(feeling) ? feeling : 'none'}`, `e=${ENERGY.includes(energy) ? energy : 'none'}`);
  parts.push(`c=${personalized ? 1 : 0}`);
  return parts.join('|');
}

/** Decode; unknown or malformed codes give a safe, minimal object. Feeling/energy only for c=1. */
export function decodeContext(code) {
  const out = { timeOfDay: null, minutes: null, personalized: false };
  if (typeof code !== 'string' || code.length > 200) return out;
  const [version, ...rest] = code.split('|');
  if (version !== 'v1') return out;
  const kv = Object.fromEntries(rest.map(p => p.split('=')).filter(p => p.length === 2));
  out.timeOfDay = TODS.includes(kv.tod) ? kv.tod : null;
  out.minutes = MINUTES.includes(Number(kv.t)) ? Number(kv.t) : null;
  out.personalized = kv.c === '1';
  if (out.personalized) {
    out.feeling = MOODS.includes(kv.f) ? kv.f : null;
    out.energy = ENERGY.includes(kv.e) ? kv.e : null;
  }
  return out;
}
export const isPersonalizedCode = code => decodeContext(code).personalized;
