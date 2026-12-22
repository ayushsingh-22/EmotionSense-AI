// Phase 3-2: client for /api/me/recommendations (docs/PHASE_3_PLAN.md §7).
// Only the GET is retried on 503 (safe read); create, select and clear are never replayed.
import { beginSuggestions, clearSuggestions } from './suggestionCache';
export { storeSuggestions, readSuggestions, SUGGESTIONS_KEY } from './suggestionCache';
import { request } from './wellbeing';

export type SuggestionItem = { position: number; contentItemId: string; title: string; type: string; durationSeconds: number | null; imageUrl: string | null; hasAudio: boolean; reasonCodes: string[]; reason: string };
export type SupportBlock = { title: string; body: string[]; contacts: { label: string; tel: string }[] };
export type SuggestionRun = { runId: string; rulesVersion: string; personalized: boolean; support: SupportBlock | null; items: SuggestionItem[]; emptyReason: string | null };
export type RightNowInput = { feeling?: string; energy?: 'low' | 'medium' | 'high'; minutes?: 5 | 10 | 20; distress?: boolean; timezone?: string };
export type RecentRun = { id: string; createdAt: string; personalized: boolean; selectedPosition: number | null; items: { position: number; contentItemId: string; title: string | null; type: string | null; durationSeconds: number | null }[] };
export type SessionRow = { id: string; contentItemId: string; status: string };
type Envelope<T> = { data: T };

export const recommendations = {
  create: async (input: RightNowInput) => {
    const active = beginSuggestions();
    const result = await request<Envelope<SuggestionRun>>({ url: '/api/me/recommendations', method: 'POST', data: input }, false);
    if (!active()) throw new Error('Recommendation request superseded');
    return result;
  },
  recent: (limit = 1, onRetry?: () => void) => request<{ data: RecentRun[]; nextCursor: string | null }>({ url: '/api/me/recommendations', params: { limit: String(limit) } }, true, onRetry),
  clear: async () => {
    await request<void>({ url: '/api/me/recommendations', method: 'DELETE' }, false);
    clearSuggestions();
  },
  select: (runId: string, position: number) => request<Envelope<{ session: SessionRow }>>({ url: `/api/me/recommendations/${runId}/selection`, method: 'POST', data: { position } }, false)
};

type Failure = { response?: { status?: number } };
export type SuggestionAction = 'create' | 'load' | 'select' | 'clear';

/** Visible, specific message for every failure (never fail silently). */
export function suggestionErrorMessage(error: unknown, action: SuggestionAction): string {
  const status = (error as Failure)?.response?.status;
  if (status === undefined) return action === 'load' ? "You're offline. Check your connection and try again." : 'Not sent yet. Check your connection and try again.';
  if (status === 429) return action === 'clear' ? 'Please wait a little before clearing your history again.' : "You've asked for suggestions a lot just now. Please try again in a minute.";
  if (status === 503) return 'The service is waking up. Please try again in a moment.';
  if (action === 'select' && status === 409) return 'This suggestion has expired. Get new suggestions to continue.';
  if (action === 'select' && status === 404) return 'This suggestion is no longer available. Get new suggestions to continue.';
  if (status === 401) return 'Your session has ended. Please log in again.';
  if (status === 400) return "That request wasn't accepted. Please choose your answers again.";
  return 'Something went wrong. Please try again.';
}
