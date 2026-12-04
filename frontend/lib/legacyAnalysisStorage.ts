export const preferencesStorageKey = "mindhaven-talk-preferences";
const legacyStorageKey = "emotion-ai-storage";

export function clearLegacyAnalysisStorage(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
  try {
    const value = storage.getItem(legacyStorageKey);
    if (value === null) return;
    try {
      if (storage.getItem(preferencesStorageKey) === null) {
        const { state } = JSON.parse(value);
        if (state && typeof state === "object") {
          const { defaultMode, voiceEnabled, ttsEnabled } = state.preferences ?? {};
          storage.setItem(preferencesStorageKey, JSON.stringify({
            version: 0,
            state: {
              preferences: {
                defaultMode: defaultMode === "voice" ? "voice" : "text",
                voiceEnabled: voiceEnabled !== false,
                ttsEnabled: ttsEnabled !== false,
              },
              chatOverrides: state.chatOverrides,
            },
          }));
        }
      }
    } finally {
      storage.removeItem(legacyStorageKey);
    }
  } catch {
    // The browser may block access to local storage.
  }
}
