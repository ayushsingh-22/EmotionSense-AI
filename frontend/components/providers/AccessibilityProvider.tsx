"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { wellbeing, type Preferences } from "@/lib/wellbeing";

type Accessibility = Preferences["accessibility"];
const ApplyPreferences = createContext<(settings: Accessibility) => void>(() => {});

export function useApplyAccessibilityPreferences() {
  return useContext(ApplyPreferences);
}

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [saved, setSaved] = useState<{ userId: string; settings: Accessibility }>();
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const settings = saved?.userId === userId ? saved?.settings : undefined;
  const reduceMotion = !!settings?.reduceMotion;

  useEffect(() => {
    if (!userId) {
      setSaved(undefined);
      return;
    }
    let active = true;
    void wellbeing.preferences().then(({ data }) => {
      if (active) setSaved(previous => previous?.userId === userId ? previous : { userId, settings: data.accessibility });
    }).catch(() => {});
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setSystemReducedMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.reduceMotion = String(reduceMotion || systemReducedMotion);
    root.dataset.largeText = String(!!settings?.largeText);
    return () => {
      delete root.dataset.reduceMotion;
      delete root.dataset.largeText;
    };
  }, [reduceMotion, systemReducedMotion, settings?.largeText]);

  return (
    <ApplyPreferences.Provider value={settings => { if (userId) setSaved({ userId, settings }); }}>
      <MotionConfig reducedMotion={reduceMotion || systemReducedMotion ? "always" : "user"}>
        {children}
      </MotionConfig>
    </ApplyPreferences.Provider>
  );
}
