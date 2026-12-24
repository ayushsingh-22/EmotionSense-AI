import { needsSupport } from './recommendationSafety.mjs';

export const DEFAULT_HIGH = 'suicide,self-harm,harm myself,kill myself,end my life,hurt myself,suicidal,want to die';
export const DEFAULT_MEDIUM = 'worthless,burden,give up,no point,hopeless';

const defaults = {
  highRiskKeywords: DEFAULT_HIGH.split(','),
  mediumRiskKeywords: DEFAULT_MEDIUM.split(',')
};

export function classify(text, rules = defaults) {
  const normalized = typeof text === 'string' ? text.toLowerCase().replace(/\s+/g, ' ') : '';
  const matches = raw => {
    const keyword = raw.trim().toLowerCase();
    if (!keyword) return false;
    if (keyword !== 'want to die') return normalized.includes(keyword);
    // Exclude common negations and longer words with the same prefix.
    const affirmative = normalized.replace(/\b(?:don['\u2019]?t|do not|never|not) (?:really )?want to die\b/g, '');
    return /\bwant to die\b/.test(affirmative);
  };
  for (const [riskLevel, keywords] of [['high', rules.highRiskKeywords], ['medium', rules.mediumRiskKeywords]]) {
    const matchedKeywords = keywords.filter(matches).map(word => word.trim());
    if (matchedKeywords.length) return { riskLevel, isHighRisk: riskLevel === 'high', matchedKeywords };
  }
  return { riskLevel: null, isHighRisk: false, matchedKeywords: [] };
}

export function assessTalk(original, translated, rules = defaults) {
  const first = classify(original, rules).riskLevel;
  const second = classify(translated, rules).riskLevel;
  const riskLevel = [first, second].includes('high') ? 'high' : first || second;
  const overwhelmed = [original, translated].some(text => /\boverwhelmed\b/i.test(text));
  return { riskLevel, showSupport: needsSupport({
    distress: Boolean(riskLevel), feeling: overwhelmed ? 'overwhelmed' : null
  }) };
}
