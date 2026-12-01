'use client';
import { ActivityPlayer } from '@/components/ActivityPlayer';
import { recommendations, suggestionErrorMessage, type SuggestionItem } from '@/lib/recommendations';
import { durationLabel } from '@/lib/rightNow';

/** One suggestion: artwork, title, duration, reason, and Start via the selection API. */
export function SuggestionCard({ runId, item }: { runId: string; item: SuggestionItem }) {
  const headingId = `suggestion-${item.position}`;
  return (
    <article aria-labelledby={headingId} data-section="suggestion" data-position={item.position} className="flex flex-col gap-3 rounded-2xl border p-4">
      {item.imageUrl && <img src={item.imageUrl} alt="" className="aspect-video w-full rounded-xl object-cover" />}
      <div>
        <h3 id={headingId} className="text-lg font-semibold">{item.title}</h3>
        <p className="text-sm text-muted-foreground">{durationLabel(item.durationSeconds)}{item.type ? ` · ${item.type}` : ''}</p>
      </div>
      <p className="text-sm">{item.reason}</p>
      <ActivityPlayer
        content={{ id: item.contentItemId, title: item.title, type: item.type, durationSeconds: item.durationSeconds, hasAudio: item.hasAudio }}
        startLabel="Start"
        startSession={async () => (await recommendations.select(runId, item.position)).data.session.id}
        sessionError={e => suggestionErrorMessage(e, 'select')} />
    </article>
  );
}
