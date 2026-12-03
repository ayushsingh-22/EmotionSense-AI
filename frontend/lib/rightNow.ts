// "Right now" card state: pure, no imports, so the rules are unit-tested directly.
export const FEELINGS = [
  { value: 'calm', label: 'Calm' }, { value: 'happy', label: 'Happy' }, { value: 'sad', label: 'Sad' }, { value: 'anxious', label: 'Anxious' },
  { value: 'angry', label: 'Angry' }, { value: 'tired', label: 'Tired' }, { value: 'stressed', label: 'Stressed' },
  { value: 'neutral', label: 'Neutral' }, { value: 'hopeful', label: 'Hopeful' }, { value: 'overwhelmed', label: 'Overwhelmed' }
] as const;
export const ENERGY_OPTIONS = [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }] as const;
export const TIME_OPTIONS = [{ value: 5, label: '5 min' }, { value: 10, label: '10 min' }, { value: 20, label: '20 min' }] as const;
export const HARD_TO_COPE_LABEL = "I'm finding it hard to cope";

export type RightNowState = { feeling: string | null; distress: boolean; energy: 'low' | 'medium' | 'high' | null; minutes: 5 | 10 | 20 | null };
export const initialRightNow: RightNowState = { feeling: null, distress: false, energy: null, minutes: null };

/** Single-choice toggle: picking the selected value again clears it. */
export const toggle = <T,>(current: T | null, value: T): T | null => (current === value ? null : value);

/** "Hard to cope" works without a feeling; otherwise a feeling is required. */
export const canSubmit = (s: RightNowState) => s.distress || s.feeling !== null;

/** Request body with only the chosen keys (the API rejects unknown or null keys). */
export function buildRequest(s: RightNowState, timezone?: string) {
  const body: { feeling?: string; distress?: boolean; energy?: 'low' | 'medium' | 'high'; minutes?: 5 | 10 | 20; timezone?: string } = {};
  if (s.feeling) body.feeling = s.feeling;
  if (s.distress) body.distress = true;
  if (s.energy) body.energy = s.energy;
  if (s.minutes) body.minutes = s.minutes;
  if (timezone) body.timezone = timezone;
  return body;
}
export const browserTimezone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { return undefined; } };
export const durationLabel = (seconds: number | null) => (seconds == null ? '' : seconds < 60 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`);
