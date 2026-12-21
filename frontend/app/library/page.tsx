'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, ChevronRight, Headphones, Leaf, LoaderCircle, Moon, Wind } from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { Button } from '@/components/ui/button';
import { ActivityPlayer } from '@/components/ActivityPlayer';
import { ActivityArt, ActivityGuide } from '@/components/ActivityArt';
import { userMessage, wellbeing, type Content } from '@/lib/wellbeing';
import { durationLabel } from '@/lib/rightNow';

const filters = [
  { type: '', name: 'All activities', Icon: Headphones },
  { type: 'breathing', name: 'Breathing', Icon: Wind },
  { type: 'meditation', name: 'Meditation', Icon: Leaf },
  { type: 'audio', name: 'Sounds', Icon: AudioLines },
  { type: 'sleep', name: 'Sleep', Icon: Moon },
];

export default function LibraryPage() {
  const [items, setItems] = useState<Content[]>([]);
  const [selected, setSelected] = useState<Content | null>(null);
  const [type, setType] = useState(''), [need, setNeed] = useState(''), [duration, setDuration] = useState('');
  const [next, setNext] = useState<string | null>(null), [status, setStatus] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const latestList = useRef(0), latestChoice = useRef(0);
  const details = useRef<HTMLElement>(null);

  const load = useCallback(async (cursor?: string) => {
    const version = ++latestList.current;
    const params: Record<string, string> = {};
    if (type) params.type = type;
    if (need) params.need = need;
    if (duration) params.maxDurationSeconds = duration;
    if (cursor) params.cursor = cursor;
    return wellbeing.content(params, () => setStatus('Reconnecting…')).then(result => {
      if (version !== latestList.current) return;
      setItems(old => cursor ? [...old, ...result.data] : result.data);
      setNext(result.nextCursor);
      setStatus('');
    }, error => {
      if (version === latestList.current) setStatus(userMessage(error));
    }).finally(() => {
      if (version === latestList.current) setLoading(false);
    });
  }, [type, need, duration]);

  useEffect(() => { void load(); }, [load]);

  const choose = useCallback(async (item: Pick<Content, "id">) => {
    const version = ++latestChoice.current;

    return wellbeing.item(item.id).then(result => {
      if (version !== latestChoice.current) return;
      setSelected(result.data);
      setStatus('');
      requestAnimationFrame(() => {
        details.current?.focus({ preventScroll: true });
        details.current?.scrollIntoView({ block: 'nearest' });
      });
    }, error => {
      if (version === latestChoice.current) setStatus(userMessage(error));
    }).finally(() => {
      if (version === latestChoice.current) setOpening(null);
    });
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('activity');
    if (id && /^[\w-]+$/.test(id)) void choose({ id });
  }, [choose]);

  return (
    <AuthGuard requireAuth>
      <div className="space-y-6">
        <header>
          <h1 className="text-headline-lg-mobile sm:text-headline-lg">Activity library</h1>
          <p className="mt-2 text-muted-foreground">Find a sound, a breathing exercise or a quiet moment.</p>
        </header>
        <div role="group" aria-label="Activity type" className="flex flex-wrap gap-2">
          {filters.map(({ type: value, name, Icon }) => (
            <button key={name} type="button" aria-pressed={type === value} onClick={() => { if (type !== value) { setLoading(true); setType(value); } }}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary">
              <Icon size={17} aria-hidden="true" />{name}
            </button>
          ))}
        </div>
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <section className="min-w-0 space-y-3" aria-label="Available activities">
            <div className="grid grid-cols-2 gap-3 text-sm font-medium">
              <label>What you need
                <select className="mt-1 block w-full border capitalize" value={need} onChange={e => { setLoading(true); setNeed(e.target.value); }}>
                  <option value="">Any</option>
                  {['relax', 'sleep', 'focus', 'anxiety', 'stress', 'mindfulness'].map(x => <option key={x}>{x}</option>)}
                </select>
              </label>
              <label>Maximum duration
                <select className="mt-1 block w-full border" value={duration} onChange={e => { setLoading(true); setDuration(e.target.value); }}>
                  <option value="">Any</option><option value="300">5 minutes</option><option value="600">10 minutes</option><option value="1200">20 minutes</option>
                </select>
              </label>
            </div>
            {(type || need || duration) && <Button variant="text" onClick={() => { setLoading(true); setNeed(''); setDuration(''); setType(''); }}>Clear filters</Button>}
            <p role="status" className="text-sm text-muted-foreground empty:hidden">{status || (loading ? 'Loading activities…' : '')}</p>
            {!loading && !items.length && !status && <p className="rounded-xl border p-6 text-muted-foreground">There are no activities here yet. Please check back later or try another filter.</p>}
            {items.map(item => (
              <button key={item.id} type="button" aria-pressed={selected?.id === item.id} aria-busy={opening === item.id}
                className="group flex w-full items-center gap-3 rounded-2xl border bg-card p-2.5 text-left transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary-container/60"
                onClick={() => { setOpening(item.id); void choose(item); }}>
                <ActivityArt src={item.imageUrl} className="h-16 w-20 shrink-0 rounded-xl sm:w-24" />
                <span className="min-w-0 flex-1">
                  <span className="block font-heading text-lg font-bold">{item.title}</span>
                  <span className="text-sm text-muted-foreground"><span className="capitalize">{item.type}</span> · {durationLabel(item.durationSeconds)}</span>
                </span>
                {opening === item.id ? <LoaderCircle className="animate-spin" /> : <ChevronRight className="shrink-0 text-primary" aria-hidden="true" />}
              </button>
            ))}
            {next && <Button disabled={loading} variant="outline" onClick={() => { setLoading(true); void load(next); }}>Load more</Button>}
          </section>
          <section ref={details} tabIndex={-1} aria-label="Activity details"
            className="min-w-0 rounded-xl border bg-card shadow-soft empty:hidden md:sticky md:top-5">
            {selected ? <>
              <ActivityArt src={selected.imageUrl} className="aspect-[2.3] w-full rounded-t-xl" />
              <div className="p-5">
                <p className="mb-2 text-sm font-medium text-primary"><span className="capitalize">{selected.type}</span> · {durationLabel(selected.durationSeconds)}</p>
                <h2 className="display-face text-2xl font-semibold">{selected.title}</h2>
                <p className="my-2 text-muted-foreground">{selected.description}</p>
                <ActivityGuide src={selected.imageUrl} type={selected.type} />
                <ActivityPlayer key={selected.id} content={selected} startSession={async () => (await wellbeing.start(selected.id)).data.id} />
              </div>
            </> : items.length > 0 && (
              <div className="hidden md:block">
                <ActivityArt src={items[0].imageUrl} className="aspect-[2.3] w-full rounded-t-xl" />
                <div className="p-6">
                  <p className="text-sm font-semibold text-primary">Try this first</p>
                  <h2 className="display-face mt-2 text-2xl font-medium">{items[0].title}</h2>
                  <p className="my-3 text-muted-foreground">{items[0].description}</p>
                  <Button onClick={() => { setOpening(items[0].id); void choose(items[0]); }}>Open player <Headphones aria-hidden="true" /></Button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </AuthGuard>
  );
}
