// Start flow for ActivityPlayer, pure (no imports) so every failure path is unit-tested.
// Order: resolve the audio URL FIRST, then create the session. A playback failure therefore
// never leaves an orphan "started" session.

export type StartStage = 'unavailable' | 'playback' | 'session';
export class StartError extends Error {
  constructor(readonly stage: StartStage, message: string) { super(message); this.name = 'StartError'; }
}
type Failure = { response?: { status?: number } };
const status = (e: unknown) => (e as Failure)?.response?.status;

export function playbackMessage(e: unknown) {
  const s = status(e);
  if (s === undefined) return "We couldn't reach the service to load this audio. Check your connection and try again.";
  if (s === 503) return 'The service is waking up. Please try again in a moment.';
  if (s === 404) return 'This activity is no longer available.';
  return "We couldn't load this activity's audio. Please try again.";
}
export function sessionMessage(e: unknown) {
  const s = status(e);
  if (s === undefined) return 'Not started yet. Check your connection and try again.';
  if (s === 503) return 'The service is waking up. Please try again in a moment.';
  if (s === 429) return 'Too many attempts just now. Please wait a minute and try again.';
  return "We couldn't start this activity. Please try again.";
}
export const UNAVAILABLE_MESSAGE = "Audio isn't available for this activity right now.";
export const MEDIA_ERROR_MESSAGE = "This audio couldn't be loaded. Check your connection, then press Start again.";
export const AUTOPLAY_BLOCKED_MESSAGE = 'Your browser paused autoplay. Press play on the player to begin.';

/**
 * @param resolve       → playback URL (e.g. wellbeing.playback)
 * @param startSession  → session id (activity-sessions POST, or a suggestion selection)
 * @param sessionError  optional mapper for session failures (e.g. "suggestion expired")
 */
export async function startActivity({ hasAudio, resolve, startSession, sessionError = sessionMessage }:
  { hasAudio: boolean; resolve: () => Promise<string>; startSession: () => Promise<string>; sessionError?: (e: unknown) => string }) {
  if (!hasAudio) throw new StartError('unavailable', UNAVAILABLE_MESSAGE);
  let url: string;
  try { url = await resolve(); } catch (e) { throw new StartError('playback', playbackMessage(e)); }
  if (!url) throw new StartError('playback', playbackMessage(undefined));
  let sessionId: string;
  try { sessionId = await startSession(); } catch (e) { throw new StartError('session', sessionError(e)); }
  return { url, sessionId };
}

/** Explicitly handle the audio.play() promise: autoplay rejection is not a failure. */
export async function playAudio(el: { play: () => Promise<void> | void } | null): Promise<'playing' | 'blocked' | 'failed'> {
  if (!el) return 'failed';
  try { await el.play(); return 'playing'; }
  catch (e) { return (e as { name?: string })?.name === 'NotAllowedError' ? 'blocked' : 'failed'; }
}
