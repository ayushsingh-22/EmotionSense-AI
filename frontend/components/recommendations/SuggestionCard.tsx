'use client';
import { ActivityPlayer } from '@/components/ActivityPlayer';
import { recommendations, suggestionErrorMessage, type SuggestionItem } from '@/lib/recommendations';
import { durationLabel } from '@/lib/rightNow';

/** One suggestion: artwork, title, duration, reason, and Start via the selection API. */
export function SuggestionCard({ runId, item, calm = false }: { runId: string; item: SuggestionItem; calm?: boolean }) {
  const headingId = `suggestion-${item.position}`;
  const duration = durationLabel(item.durationSeconds);
  return (
    <article aria-labelledby={headingId} data-section="suggestion" data-position={item.position} className="tonal-card flex min-w-0 flex-col gap-3 rounded-xl bg-surface-container-lowest p-gutter-lg">
      {!calm && item.imageUrl && <img src={item.imageUrl} alt="" className="aspect-video w-full rounded-lg bg-surface-container-low object-cover" />}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={headingId} className="min-w-0 text-title-lg">{item.title}</h3>
        {duration && <p className="rounded-full bg-secondary-container px-2 py-1 text-label-sm text-on-secondary-container">{duration}</p>}
      </div>
      <p className="flex-1 text-body-sm text-on-surface-variant">{item.reason}</p>
      <ActivityPlayer
        content={{ id: item.contentItemId, title: item.title, type: item.type, durationSeconds: item.durationSeconds, hasAudio: item.hasAudio }}
        startLabel="Start"
        compact
        startSession={async () => (await recommendations.select(runId, item.position)).data.session.id}
        sessionError={e => suggestionErrorMessage(e, 'select')} />
    </article>
  );
}
