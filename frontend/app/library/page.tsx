'use client';
import { useCallback, useEffect, useState } from 'react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { Button } from '@/components/ui/button';
import { ActivityPlayer } from '@/components/ActivityPlayer';
import { userMessage, wellbeing, type Content } from '@/lib/wellbeing';

const field = 'mt-2 block w-full min-h-11 rounded border border-input bg-surface px-3 py-2 text-on-surface';

export default function LibraryPage() {
  const [items, setItems] = useState<Content[]>([]), [selected, setSelected] = useState<Content | null>(null);
  const [type, setType] = useState(''), [need, setNeed] = useState(''), [duration, setDuration] = useState('');
  const [next, setNext] = useState<string | null>(null), [status, setStatus] = useState(''), [opening, setOpening] = useState<string | null>(null);
  const load = useCallback(async (cursor?: string) => {
    const params: Record<string, string> = {};
    if (type) params.type = type; if (need) params.need = need; if (duration) params.maxDurationSeconds = duration; if (cursor) params.cursor = cursor;
    try { const r = await wellbeing.content(params, () => setStatus('Service waking up, retrying…')); setItems(old => (cursor ? [...old, ...r.data] : r.data)); setNext(r.nextCursor); setStatus(''); }
    catch (e) { setStatus(userMessage(e)); }
  }, [type, need, duration]);
  useEffect(() => { void load(); }, [load]);
  // Switching item unmounts the previous player, which closes any running session.
  const choose = async (item: Content) => {
    setOpening(item.id);
    try { setSelected((await wellbeing.item(item.id)).data); setStatus(''); }
    catch (e) { setStatus(userMessage(e)); } finally { setOpening(null); }
  };
  return (
    <AuthGuard requireAuth>
      <div className="mx-auto max-w-5xl space-y-6">
        <header><p className="text-sm text-muted-foreground">Take a moment</p><h1 className="text-headline-lg-mobile sm:text-headline-lg">Activity library</h1><p className="mt-2 text-muted-foreground">Find something that feels right for you today.</p></header>
        <div className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-3">
          <label className="text-sm">Type <select className={field} value={type} onChange={e => setType(e.target.value)}><option value="">All</option>{['audio', 'breathing', 'meditation', 'sleep'].map(x => <option key={x}>{x}</option>)}</select></label>
          <label className="text-sm">Need <select className={field} value={need} onChange={e => setNeed(e.target.value)}><option value="">All</option>{['relax', 'sleep', 'focus', 'anxiety', 'stress', 'mindfulness'].map(x => <option key={x}>{x}</option>)}</select></label>
          <label className="text-sm">Maximum duration <select className={field} value={duration} onChange={e => setDuration(e.target.value)}><option value="">Any</option><option value="300">5 minutes</option><option value="600">10 minutes</option><option value="1200">20 minutes</option></select></label>
        </div>
        <p role="status" className="text-sm">{status}</p>
        <div className="grid gap-8 md:grid-cols-2">
          <section className="space-y-3" aria-label="Available activities">
            {items.length === 0
              ? <p className="rounded-xl border p-6 text-muted-foreground">There are no activities here yet. Please check back later or try another filter.</p>
              : items.map(x => <button key={x.id} aria-pressed={selected?.id === x.id} aria-busy={opening === x.id} className="block w-full rounded-xl border bg-card p-5 aria-pressed:border-primary aria-pressed:bg-primary-container text-left hover:bg-surface-variant focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => choose(x)}><span className="font-medium">{x.title}</span><span className="ml-2 text-sm text-muted-foreground">{x.durationSeconds != null ? `${Math.ceil(x.durationSeconds / 60)} min` : x.type}</span></button>)}
            {next && <Button variant="outline" onClick={() => load(next)}>Load more</Button>}
          </section>
          <section aria-label="Activity details" className="space-y-4 self-start rounded-xl bg-card p-5 shadow-soft">
            {selected ? <>
              <h2 className="text-2xl font-semibold">{selected.title}</h2>
              {selected.imageUrl && <img src={selected.imageUrl} alt="" className="max-h-56 w-full rounded-xl object-cover" />}
              <p className="text-muted-foreground">{selected.description}</p>
              <ActivityPlayer key={selected.id} content={selected} startSession={async () => (await wellbeing.start(selected.id)).data.id} />
            </> : <p className="text-muted-foreground">Choose an activity to see its details.</p>}
          </section>
        </div>
      </div>
    </AuthGuard>
  );
}
