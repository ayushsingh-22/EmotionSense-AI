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
    case 'grounding': return lead ? (ctx.type === 'breathing' ? 'A short, steady breathing guide' : 'A short, quiet pause') : 'it is short and steady';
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

// PENDING SAFETY REVIEW (decision D6): reviewed by someone qualified in mental-health
// communication before launch. Never collapsible, always rendered above suggestions,
// never points to the AI chat.
export const SUPPORT_BLOCK = Object.freeze({
  reviewStatus: 'PENDING_SAFETY_REVIEW',
  title: "You don't have to go through this alone.",
  body: [
    "It sounds like things feel like a lot right now. If you're in India, you can call Tele-MANAS on 14416 (or 1-800-891-4416) to talk to a trained counsellor. If you or someone else is in immediate danger, please call 112.",
    'It can also help to reach out to someone you trust and let them know how you are feeling.',
    'If it helps, here are a few gentle things you could try while you reach out.'
  ],
  contacts: Object.freeze([
    Object.freeze({ label: 'Tele-MANAS', tel: '14416' }),
    Object.freeze({ label: 'Tele-MANAS (alternate)', tel: '1-800-891-4416' }),
    Object.freeze({ label: 'Emergency', tel: '112' })
  ])
});
export const needsSupport = input => input.distress === true || input.feeling === 'overwhelmed';
