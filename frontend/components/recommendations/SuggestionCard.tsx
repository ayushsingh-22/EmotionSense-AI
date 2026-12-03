'use client';
import { ActivityPlayer } from '@/components/ActivityPlayer';
import { activityCardTone } from '@/components/activityCardTone';
import { recommendations, suggestionErrorMessage, type SuggestionItem } from '@/lib/recommendations';
import { durationLabel } from '@/lib/rightNow';

/** One suggestion: artwork, title, duration, reason, and Start via the selection API. */
export function SuggestionCard({ runId, item, calm = false }: { runId: string; item: SuggestionItem; calm?: boolean }) {
  const headingId = `suggestion-${item.position}`;
  const duration = durationLabel(item.durationSeconds);
  const Heading = calm ? 'h3' : 'h2';
  return (
    <article aria-labelledby={headingId} data-section="suggestion" data-position={item.position} data-activity-type={item.type} className={'tonal-card flex min-w-0 flex-col gap-3 rounded-xl p-gutter-lg ' + activityCardTone(item.type)}>
      {!calm && item.imageUrl && <img src={item.imageUrl} alt="" className="aspect-video w-full rounded-lg bg-surface-container-low object-cover" />}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Heading id={headingId} className="min-w-0 text-title-lg">{item.title}</Heading>
        {duration && <p className="rounded-full bg-surface px-2 py-1 text-label-sm text-on-surface">{duration}</p>}
      </div>
      <p data-suggestion-reason className="flex-1 text-body-sm">{item.reason}</p>
      <ActivityPlayer
        content={{ id: item.contentItemId, title: item.title, type: item.type, durationSeconds: item.durationSeconds, hasAudio: item.hasAudio }}
        startLabel="Start"
        compact
        startSession={async () => (await recommendations.select(runId, item.position)).data.session.id}
        sessionError={e => suggestionErrorMessage(e, 'select')} />
    </article>
  );
}
