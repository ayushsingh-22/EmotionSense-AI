'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { SuggestionsView } from '@/components/recommendations/SuggestionsView';
import { recommendations, readSuggestions, suggestionErrorMessage, type RecentRun, type SuggestionRun } from '@/lib/recommendations';

export default function SuggestionsPage() {
  const [run, setRun] = useState<SuggestionRun | null>(null);
  const [recent, setRecent] = useState<RecentRun | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'none' | 'error'>('loading');
  const [message, setMessage] = useState('');
  useEffect(() => {
    let live = true;
    // sessionStorage exists only in the browser, so it is read after mount (not during SSR).
    void (async () => {
      const stored = readSuggestions();
      if (stored) { if (live) { setRun(stored); setState('ready'); } return; }
      try {
        const r = await recommendations.recent(1, () => { if (live) setMessage('The service is waking up, retrying…'); });
        if (live) { setRecent(r.data[0] ?? null); setState('none'); setMessage(''); }
      } catch (e) { if (live) { setState('error'); setMessage(suggestionErrorMessage(e, 'load')); } }
    })();
    return () => { live = false; };
  }, []);
  return (
    <AuthGuard requireAuth>
      <div className="mx-auto max-w-[52rem] space-y-gutter-xl">
        <Link href="/#right-now" className="inline-flex min-h-11 items-center gap-2 rounded-full text-label-md text-on-surface-variant hover:text-primary">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Home
        </Link>
        <header className={run?.support ? 'sr-only' : undefined}>
          <p className="text-label-md text-on-surface-variant">Right now</p>
          <h1 className="text-headline-lg-mobile sm:text-headline-lg">Your suggestions</h1>
        </header>
        {state === 'loading' && <p role="status">{message || 'Loading…'}</p>}
        {state === 'ready' && run && <SuggestionsView run={run} />}
        {state === 'error' && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-800 dark:bg-red-950 dark:text-red-200">{message}</p>}
        {(state === 'none' || state === 'error') && (
          <div className="space-y-3 rounded-2xl border p-5">
            {recent && recent.items.length > 0 && <>
              <h2 className="font-semibold">Your last suggestions</h2>
              <ul className="list-disc pl-5 text-sm">{recent.items.map(i => <li key={i.position}>{i.title ?? 'Activity'}</li>)}</ul>
            </>}
            <p>Tell us how you feel right now to get fresh suggestions.</p>
            <Link href="/#right-now" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-primary-foreground">Get suggestions</Link>
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
