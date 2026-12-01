'use client';
// Presentational suggestions screen: support block FIRST (whenever returned), then the
// personalisation note, then up to 3 cards or the empty state. No data fetching here.
import Link from 'next/link';
import { SupportBlock } from './SupportBlock';
import { SuggestionCard } from './SuggestionCard';
import type { SuggestionRun } from '@/lib/recommendations';

export function SuggestionsView({ run }: { run: SuggestionRun }) {
  return (
    <div className="space-y-6">
      {run.support && <SupportBlock support={run.support} />}
      <section aria-labelledby="suggestions-heading" data-section="suggestions" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="suggestions-heading" className="text-2xl font-semibold">{run.support ? 'Gentle things you could try' : 'Suggestions for right now'}</h2>
          <Link href="/#right-now" className="text-sm underline underline-offset-4">Get new suggestions</Link>
        </div>
        {!run.personalized && (
          <p data-section="personalisation-note" className="text-sm text-muted-foreground">
            These suggestions are based only on what you just shared and your settings. To include your history, turn on{' '}
            <Link href="/settings" className="underline underline-offset-4">Personalised suggestions in Settings</Link>.
          </p>
        )}
        {run.items.length === 0 ? (
          <div data-section="empty" className="space-y-3 rounded-2xl border p-5">
            <p>We couldn&apos;t find a matching activity right now.</p>
            {/* The Chat link appears only here, never inside the support block. */}
            <div className="flex flex-wrap gap-3">
              <Link href="/library" className="inline-flex min-h-11 items-center rounded-lg border px-4">Browse the library</Link>
              <Link href="/chat" className="inline-flex min-h-11 items-center rounded-lg border px-4">Talk it through in chat</Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {run.items.slice(0, 3).map(item => <SuggestionCard key={item.position} runId={run.runId} item={item} />)}
          </div>
        )}
      </section>
    </div>
  );
}
