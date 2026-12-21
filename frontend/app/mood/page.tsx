'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BatteryCharging, Heart, NotebookPen } from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { Button } from '@/components/ui/button';
import { MoodChoices, MoodFace } from '@/components/MoodChoices';
import { HistoryRange } from '@/components/HistoryRange';
import { bytes, dateRange, moodLabels, userMessage, wellbeing, type Mood } from '@/lib/wellbeing';

const choices = moodLabels.map(value => ({ value, label: value }));

function Score({ title, score, onChange }: {
  title: string;
  score: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 flex items-center gap-2 font-semibold">
        {title === 'Mood' ? <Heart size={18} aria-hidden="true" /> : <BatteryCharging size={18} aria-hidden="true" />}
        {title} score <span className="text-sm font-normal text-muted-foreground">{score ? score + ' / 10' : 'Optional'}</span>
      </legend>
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
        {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
          <button key={n} type="button" aria-pressed={score === n} onClick={() => onChange(score === n ? null : n)}
            className={'min-h-11 rounded-xl border text-sm font-semibold transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary ' +
              (n <= (score || 0) ? 'bg-primary-container text-on-primary-container' : 'bg-surface')}>
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>1 · Low</span><span>10 · High</span></div>
    </fieldset>
  );
}

export default function MoodPage() {
  const [label, setLabel] = useState('');
  const [mood, setMood] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [range, setRange] = useState(dateRange);
  const [items, setItems] = useState<Mood[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [historyStatus, setHistoryStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [timezone, setTimezone] = useState('UTC');
  const latest = useRef(0);

  const load = useCallback(async (cursor?: string) => {
    const version = ++latest.current;
    return wellbeing.moods({ ...range, ...(cursor ? { cursor } : {}) }).then(page => {
      if (latest.current !== version) return;
      setItems(old => cursor ? [...old, ...page.data] : page.data);
      setNext(page.nextCursor);
      setHistoryStatus('');
    }, error => {
      if (latest.current === version) setHistoryStatus(userMessage(error));
    });
  }, [range]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void wellbeing.preferences().then(x => setTimezone(x.data.timezone)).catch(() => {}); }, []);

  const size = bytes(note);
  async function save() {
    if (!label || size > 2000 || busy) return;
    setBusy(true);
    setStatus('');
    try {
      await wellbeing.addMood({ moodLabel: label, moodScore: mood, energyScore: energy, note: note || null });
      setLabel(''); setMood(null); setEnergy(null); setNote('');
      setStatus('Check-in saved.');
      void load();
    } catch (error) {
      setStatus(userMessage(error));
    } finally { setBusy(false); }
  }

  return (
    <AuthGuard requireAuth>
      <div className="mx-auto max-w-4xl space-y-7">
        <header>
          <h1 className="text-headline-lg-mobile sm:text-headline-lg">Mood check-in</h1>
          <p className="mt-2 text-muted-foreground">Choose the feeling that fits best. Everything else is optional.</p>
        </header>
        <section className="rounded-xl border bg-card p-4 shadow-soft sm:p-7">
          <fieldset disabled={busy} className="min-w-0 space-y-6">
            <legend id="mood-question" className="display-face text-2xl font-semibold">How are you feeling?</legend>
            <MoodChoices options={choices} legend="mood-question" selected={label} onChange={value => {
              setLabel(value === label ? '' : value); setStatus('');
            }} />
            <div className="space-y-5 border-t pt-5">
              <Score title="Mood" score={mood} onChange={setMood} />
              <Score title="Energy" score={energy} onChange={setEnergy} />
            </div>
            <div>
              <label htmlFor="mood-note" className="flex items-center gap-2 font-semibold"><NotebookPen size={18} aria-hidden="true" /> A note, just for you</label>
              <textarea id="mood-note" className="mt-3 block w-full rounded-2xl border bg-surface p-4" rows={3}
                placeholder="What’s been on your mind?" aria-invalid={size > 2000} aria-describedby="note-size"
                value={note} onChange={e => setNote(e.target.value)} />
              <p id="note-size" className={'mt-1 text-right text-xs ' + (size > 2000 ? 'text-error' : 'text-muted-foreground')}>{size} / 2000 bytes</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={!label || size > 2000 || busy} onClick={save}>{busy ? 'Saving…' : 'Save check-in'}</Button>
              <p role="status" className="text-sm">{status}</p>
            </div>
          </fieldset>
        </section>
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="display-face text-2xl font-semibold">Your history</h2>
              <p className="text-sm text-muted-foreground">Dates use your saved timezone, {timezone}.</p>
            </div>
            <HistoryRange range={range} onChange={value => { setHistoryStatus('Loading check-ins…'); setRange(value); }} />
          </div>
          {historyStatus ? <p role="status">{historyStatus}</p> : !items.length ? <p className="text-muted-foreground">No check-ins in this date range yet.</p> : (
            <ul className="divide-y rounded-xl border bg-card">
              {items.map(item => (
                <li key={item.id} className="flex items-start gap-4 p-5">
                  <MoodFace value={item.moodLabel} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap justify-between gap-1">
                      <strong className="capitalize">{item.moodLabel}</strong>
                      <time className="text-sm text-muted-foreground">{new Date(item.createdAt).toLocaleString(undefined, { timeZone: timezone })}</time>
                    </div>
                    <p className="text-sm text-muted-foreground">{[item.moodScore && 'Mood ' + item.moodScore + '/10', item.energyScore && 'Energy ' + item.energyScore + '/10'].filter(Boolean).join(' · ')}</p>
                    {item.note && <p className="whitespace-pre-wrap break-words">{item.note}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {next && !historyStatus && <Button variant="outline" onClick={() => { setHistoryStatus("Loading more…"); void load(next); }}>Load more</Button>}
        </section>
      </div>
    </AuthGuard>
  );
}
