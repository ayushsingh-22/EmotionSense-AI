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

export const groundingReason = type => type === 'breathing' ? 'A short, steady breathing guide' : 'A short, quiet pause';

export function supportFor(input) {
  if (!needsSupport(input)) return null;
  const { title, body, contacts } = SUPPORT_BLOCK;
  return { title, body: [...body], contacts: contacts.map(contact => ({ ...contact })) };
}

export const MIN_RECOMMENDABLE_SECONDS = 60;
const distressTypes = new Set(['breathing', 'meditation']);
export function eligibleActivity(item, distress) {
  return !!item.hasAudio && Number.isInteger(item.durationSeconds) && item.durationSeconds >= MIN_RECOMMENDABLE_SECONDS &&
    (!distress || distressTypes.has(item.type));
}
