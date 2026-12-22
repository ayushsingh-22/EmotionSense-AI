import { groundingReason } from '../../../contracts/recommendationSafety.mjs';
// Reason text and the distress support block (docs/PHASE_3_PLAN.md §5–6).
// Reason text is composed at response time from the request; stored rows keep only codes.

const TIME_LABEL = { morning: 'morning', afternoon: 'afternoon', evening: 'evening', late_evening: 'late evening', night: 'night-time' };
export const REASON_CODES = Object.freeze(['feeling_match', 'time_of_day', 'fits_time', 'preference', 'helped_before', 'gentle_default', 'grounding']);

function phrase(code, ctx, lead) {
  const tod = TIME_LABEL[ctx.timeOfDay] || 'time of day';
  switch (code) {
    case 'feeling_match': return lead ? `Because you said you feel ${ctx.feeling}` : `you said you feel ${ctx.feeling}`;
    case 'time_of_day': return lead ? `A good fit for the ${tod}` : `it's ${tod}`;
    case 'fits_time': return lead ? `Fits in the ${ctx.minutes} minutes you have` : `it fits in the ${ctx.minutes} minutes you have`;
    case 'preference': return lead ? 'Matches the activities you prefer' : 'it matches the activities you prefer';
    case 'helped_before': return lead ? 'You said this helped last time' : 'you said it helped last time';
    case 'gentle_default': return lead ? 'A gentle option for any moment' : 'it is a gentle option for any moment';
    case 'grounding': return lead ? groundingReason(ctx.type) : 'it is short and steady';
    default: return null;
  }
}

/** "Because you said you feel anxious and it's late evening" (no trailing full stop). */
export function reasonText(codes, ctx) {
  const usable = codes.filter(c => REASON_CODES.includes(c) && !(c === 'feeling_match' && !ctx.feeling) && !(c === 'fits_time' && !ctx.minutes));
  if (!usable.length) return phrase('gentle_default', ctx, true);
  const [first, second] = usable;
  return second ? `${phrase(first, ctx, true)} and ${phrase(second, ctx, false)}` : phrase(first, ctx, true);
}

// Words that would make a medical or outcome claim, or "fix" someone. Checked by unit tests.
export const BANNED_REASON_WORDS = [/\bcures?\b/i, /\btreat(s|ment)?\b/i, /\bfix(es)?\b/i, /\bheal(s|ing)?\b/i, /\breduces?\b/i, /\bguarantee/i, /\bwill help\b/i, /\btherap/i, /\bdiagnos/i, /\bcalm down\b/i, /\bjust\b/i, /\bshould\b/i, /\bcheer up\b/i];

export { SUPPORT_BLOCK, needsSupport, supportFor } from '../../../contracts/recommendationSafety.mjs';
