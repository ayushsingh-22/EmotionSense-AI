import test from 'node:test';
import assert from 'node:assert/strict';
import { loader } from './helpers/loadModule.mjs';

const { clearLegacyAnalysisStorage, preferencesStorageKey } = loader()('lib/legacyAnalysisStorage.ts');

test('legacy analysis storage is removed and only unrelated preferences migrate', () => {
  const legacy = 'emotion-ai-storage';
  const data = new Map([[legacy, JSON.stringify({ state: {
    history: [{ result: { transcript: 'synthetic analysis' } }],
    currentAnalysis: { processedText: 'synthetic analysis' },
    preferences: { defaultMode: 'multimodal', voiceEnabled: false, ttsEnabled: true },
    chatOverrides: { session: { hiddenMessages: ['fixture'], editedMessages: {} } },
  } })], ['theme', 'dark']]);
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  clearLegacyAnalysisStorage(storage);
  assert.equal(data.has(legacy), false);
  assert.equal(data.get('theme'), 'dark');
  const updated = data.get(preferencesStorageKey);
  assert.deepEqual(JSON.parse(updated).state, {
    preferences: { defaultMode: 'text', voiceEnabled: false, ttsEnabled: true },
    chatOverrides: { session: { hiddenMessages: ['fixture'], editedMessages: {} } },
  });
  data.set(legacy, '{broken');
  clearLegacyAnalysisStorage(storage);
  assert.equal(data.has(legacy), false);
  assert.equal(data.get(preferencesStorageKey), updated);
});
