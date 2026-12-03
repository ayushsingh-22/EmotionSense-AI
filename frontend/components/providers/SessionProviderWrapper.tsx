'use client';

import { SessionProvider } from 'next-auth/react';
import { useEffect, type ReactNode } from 'react';
import { clearLegacyAnalysisStorage } from '@/lib/legacyAnalysisStorage';

export function SessionProviderWrapper({ children }: { children: ReactNode }) {
  useEffect(() => {
    try { clearLegacyAnalysisStorage(localStorage); } catch { /* Storage can be disabled. */ }
  }, []);
  return <SessionProvider>{children}</SessionProvider>;
}

export default SessionProviderWrapper;
