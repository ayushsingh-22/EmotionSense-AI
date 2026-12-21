'use client';
import { ActivityArt, ActivityGuide } from '@/components/ActivityArt';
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
    <article aria-labelledby={headingId} data-section="suggestion" data-position={item.position} data-activity-type={item.type} tabIndex={-1} id={'pick-' + item.position} className={'tonal-card flex min-w-0 flex-col rounded-xl focus:ring-2 focus:ring-primary ' + activityCardTone(item.type)}>
      {!calm && <ActivityArt src={item.imageUrl} className="aspect-[2.3] w-full rounded-t-xl" />}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Heading id={headingId} className="min-w-0 text-title-lg">{item.title}</Heading>
          {duration && <p className="rounded-full bg-surface px-2 py-1 text-label-sm text-on-surface">{duration}</p>}
        </div>
        <p data-suggestion-reason className="flex-1 text-body-sm">{item.reason}</p>
        <ActivityGuide src={item.imageUrl} type={item.type} />
        <ActivityPlayer
          content={{ id: item.contentItemId, title: item.title, type: item.type, durationSeconds: item.durationSeconds, hasAudio: item.hasAudio }}
          startLabel="Start"
          compact
          startSession={async () => (await recommendations.select(runId, item.position)).data.session.id}
          sessionError={e => suggestionErrorMessage(e, 'select')} />
      </div>
    </article>
  );
}
