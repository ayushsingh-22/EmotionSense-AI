import config from '../config/index.js';
import { assessTalk as assess } from '../../../contracts/talkSafety.mjs';

export const assessTalk = (original, translated) => assess(original, translated, config.safety);

export const datedTitle = (date = new Date()) => 'Conversation ' + date.toISOString().slice(0, 10);

export function riskySource(row) {
  const meta = row.metadata?.metadata ?? row.metadata;
  return meta?.showSupport === true || assessTalk(row.content, meta?.translatedText).showSupport;
}

export function derivedTitle(title, row) {
  return [40, 50, 60].some(length => {
    const prefix = row.content.slice(0, length);
    const suffix = row.content.length > length ? '...' : '';
    return title === prefix.trim() + suffix || title === prefix + suffix;
  });
}

export function generatedFromRisk(sessionTitle, rows) {
  return rows.some(row => row.role === 'user' && derivedTitle(sessionTitle, row) && riskySource(row));
}
