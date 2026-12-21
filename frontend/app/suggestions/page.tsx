'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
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
    <div className="mx-auto max-w-5xl space-y-gutter-xl">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className={run?.support ? 'sr-only' : 'text-headline-lg-mobile sm:text-headline-lg'}>Your suggestions</h1>
        <Link href="/#right-now" className="inline-flex min-h-11 items-center gap-2 rounded-full text-label-md text-on-surface-variant underline underline-offset-4 hover:text-primary">
          {run?.support && <ArrowLeft className="size-4" aria-hidden="true" />}
          {run?.support ? 'Back to Home' : 'Get new suggestions'}
        </Link>
      </header>
      {state === 'loading' && <p role="status">{message || 'Loading…'}</p>}
      {state === 'ready' && run && <SuggestionsView run={run} />}
      {state === 'error' && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-800 dark:bg-red-950 dark:text-red-200">{message}</p>}
      {(state === 'none' || state === 'error') && (
        <div className="space-y-3 rounded-2xl border p-5">
          {recent && recent.items.length > 0 && <>
            <h2 className="font-semibold">Your last suggestions</h2>
            <ul className="grid gap-3 sm:grid-cols-3">{recent.items.map(i => <li key={i.position}><Link className="flex min-h-14 items-center justify-between gap-2 rounded-2xl border bg-card p-4 text-primary hover:border-primary" href={'/library?activity=' + encodeURIComponent(i.contentItemId)}>{i.title ?? 'Activity'}<span aria-hidden="true">→</span></Link></li>)}</ul>
          </>}
          <p>Tell us how you feel right now to get fresh suggestions.</p>
        </div>
      )}
    </div>
  );
}
