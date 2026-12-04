"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { clearLegacyAnalysisStorage, preferencesStorageKey } from "@/lib/legacyAnalysisStorage";

type Preferences = { defaultMode: "text" | "voice"; voiceEnabled: boolean; ttsEnabled: boolean };
type ChatOverrides = Record<string, { hiddenMessages: string[]; editedMessages: Record<string, string> }>;

type State = {
  preferences: Preferences;
  updatePreferences: (patch: Partial<Preferences>) => void;
  chatOverrides: ChatOverrides;
};

export const useTalkPreferences = create<State>()(persist(
  (set) => ({
    preferences: { defaultMode: "text", voiceEnabled: true, ttsEnabled: true },
    updatePreferences: (patch) => set(state => ({ preferences: { ...state.preferences, ...patch } })),
    chatOverrides: {},
  }),
  {
    name: preferencesStorageKey,
    storage: createJSONStorage(() => {
      clearLegacyAnalysisStorage(localStorage);
      return localStorage;
    }),
    partialize: ({ preferences, chatOverrides }) => ({ preferences, chatOverrides }),
  },
));
