'use client';
// Presentational suggestions screen: support block FIRST (whenever returned), then the
// personalisation note, then up to 3 cards or the empty state. No data fetching here.
import Link from 'next/link';
import { SupportBlock } from './SupportBlock';
import { SuggestionCard } from './SuggestionCard';
import type { SuggestionRun } from '@/lib/recommendations';

export function SuggestionsView({ run }: { run: SuggestionRun }) {
  const calm = !!run.support;
  const items = run.items.slice(0, 3);
  const breathingPair = calm && items.length === 2 && items.every(item => item.type === 'breathing');
  const personalisation = !run.personalized && (
    <p data-section="personalisation-note" className="text-body-sm text-on-surface-variant">
      These suggestions are based only on what you just shared and your settings. To include your history, turn on{' '}
      <Link href="/you" className="underline underline-offset-4">personalised suggestions in You</Link>.
    </p>
  );
  return (
    <div className="space-y-gutter-xl">
      {run.support && <SupportBlock support={run.support} />}
      <section aria-labelledby="suggestions-heading" data-section="suggestions" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="suggestions-heading" className="text-headline-md">{breathingPair ? 'Two short breathing resets' : calm ? 'Gentle things you could try' : 'Suggestions for right now'}</h2>
          {!calm && <Link href="/#right-now" className="text-sm underline underline-offset-4">Get new suggestions</Link>}
        </div>
        {!calm && personalisation}
        {run.items.length === 0 ? (
          <div data-section="empty" className="space-y-3 rounded-2xl border p-5">
            <p>We couldn&apos;t find a matching activity right now.</p>
            {/* The Chat link appears only here, never inside the support block. */}
            <div className="flex flex-wrap gap-3">
              <Link href="/library" className="inline-flex min-h-11 items-center rounded-lg border px-4">Browse the library</Link>
              <Link href="/talk" className="inline-flex min-h-11 items-center rounded-lg border px-4">Talk it through in chat</Link>
            </div>
          </div>
        ) : (
          <div className={calm ? "grid gap-4 md:grid-cols-2" : "grid gap-4 md:grid-cols-3"}>
            {items.map(item => <SuggestionCard key={item.position} runId={run.runId} item={item} calm={calm} />)}
          </div>
        )}
        {calm && personalisation}
      </section>
    </div>
  );
}
