import { clearSuggestions } from './suggestionCache';
// Demo mode is fixed for this document's lifetime. Switching modes reloads
// the app so pending requests and React state cannot cross account boundaries.
export const demoEnabled = process.env.NODE_ENV === 'development';
export const demoKey = 'mindhaven-demo-v1';
export const demoUser = { id: 'demo-visitor', name: 'Alex Rivera', email: 'alex@example.test' };

export function inDemo() {
  return demoEnabled && typeof window !== 'undefined' && demoDocument;
}

const demoDocument = (() => {
  if (!demoEnabled || typeof window === 'undefined') return false;
  try { return sessionStorage.getItem(demoKey) !== null; } catch { return false; }
})();

export function beginDemo() {
  if (!demoEnabled) return;
  clearSuggestions();
  sessionStorage.setItem(demoKey, '{}');
  window.location.reload();
}

export function exitDemo() {
  sessionStorage.removeItem(demoKey);
  sessionStorage.removeItem('mindhaven-demo-suggestions');
  sessionStorage.removeItem('demo-favorites');
  window.location.replace('/');
}
