import type { SuggestionRun } from './recommendations';
import starter from '../../content/catalog.json';

export const SUGGESTIONS_KEY = 'mindhaven-suggestions-v1';
const lifetime = 30 * 60_000;
type StorageAccess = Partial<Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>>;
let current: { run: SuggestionRun; savedAt: number; failed: boolean } | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;

export function clearSuggestions(storage?: StorageAccess) {
  generation++;
  current = undefined;
  clearTimeout(timer);
  try { (storage ?? globalThis.sessionStorage)?.removeItem?.(SUGGESTIONS_KEY); } catch { /* disabled */ }
}

export function beginSuggestions() {
  clearSuggestions();
  const request = generation;
  return () => request === generation;
}

function expire(storage: StorageAccess | undefined, delay: number) {
  clearTimeout(timer);
  if (typeof window !== 'undefined') timer = setTimeout(() => clearSuggestions(storage), delay);
}

// Only display fields cross a reload. Some generated reasons echo request values.
export function storeSuggestions(run: SuggestionRun, storage?: StorageAccess) {
  const savedAt = Date.now();
  const support = run.support && {
    title: run.support.title, body: run.support.body.map(line => String(line)),
    contacts: run.support.contacts.map(({ label, tel }) => ({ label, tel }))
  };
  const items = run.items.map(({ contentItemId, title, durationSeconds, type, reason, reasonCodes }) => ({
    contentItemId, title, durationSeconds, type,
    reason: reasonCodes.some(c => c === 'feeling_match' || c === 'fits_time') || /you said you feel|minutes you have/i.test(reason)
      ? 'A gentle option for any moment' : reason
  }));
  current = { run, savedAt, failed: true };
  try {
    (storage ?? globalThis.sessionStorage).setItem!(SUGGESTIONS_KEY, JSON.stringify({ runId: run.runId, savedAt, support, items }));
    current.failed = false;
  } catch { /* Prefer the live response to stale storage. */ }
  expire(storage, lifetime);
}

export function readSuggestions(storage?: StorageAccess, now = Date.now()): SuggestionRun | null {
  try {
    const saved = current?.failed ? current : JSON.parse((storage ?? globalThis.sessionStorage)?.getItem?.(SUGGESTIONS_KEY) || 'null');
    if (!saved) return null;
    const age = now - saved.savedAt;
    if (!Number.isFinite(age) || age < 0 || age >= lifetime) {
      clearSuggestions(storage);
      return null;
    }
    expire(storage, lifetime - age);
    if (current && (current.failed || current.run.runId === saved.runId)) return current.run;
    if (typeof saved.runId !== 'string' || !Array.isArray(saved.items)) throw new Error('Invalid presentation');
    return {
      runId: saved.runId, support: saved.support, personalized: false, emptyReason: null, rulesVersion: '',
      items: saved.items.map((item: SuggestionRun['items'][number], index: number) => ({
        ...item, position: index + 1, hasAudio: true, reasonCodes: [],
        imageUrl: starter.items.find(row => row.title === item.title && row.type === item.type)?.image.path ?? null
      }))
    };
  } catch {
    clearSuggestions(storage);
    return null;
  }
}

// The consent decision belongs to the run, never to its tab cache.
export async function restorePresentation(recent: () => Promise<{ id: string; personalized: boolean }[]>) {
  const run = readSuggestions();
  if (!run || run.support || current) return;
  const version = generation;
  try {
    const match = (await recent()).find(row => row.id === run.runId);
    if (generation !== version || current) return;
    const saved = JSON.parse(sessionStorage.getItem(SUGGESTIONS_KEY) || 'null');
    if (saved?.runId !== run.runId) return;
    if (!match) return clearSuggestions();
    current = { run: { ...run, personalized: match.personalized }, savedAt: saved.savedAt, failed: false };
  } catch { /* The presentation remains usable offline. */ }
}

// Raw authenticated fetch paths (including export and password change) bypass Axios.
export function observeUnauthorized() {
  const original = window.fetch;
  const origin = window.location.origin;
  const backend = new URL(process.env.NEXT_PUBLIC_API_URL || origin, origin).origin;
  const observed: typeof window.fetch = async (input, init) => {
    const response = await original.call(window, input, init);
    if (response.status === 401) {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, origin);
      if ((url.origin === origin || url.origin === backend) && url.pathname.startsWith('/api/')) clearSuggestions();
    }
    return response;
  };
  window.fetch = observed;
  return () => { if (window.fetch === observed) window.fetch = original; };
}
