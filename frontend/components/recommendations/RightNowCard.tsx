'use client';
// Home "Right now" card. Chips are toggle buttons (aria-pressed) in labelled groups.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { recommendations, storeSuggestions, suggestionErrorMessage } from '@/lib/recommendations';
import { FEELINGS, ENERGY_OPTIONS, TIME_OPTIONS, HARD_TO_COPE_LABEL, initialRightNow, toggle, canSubmit, buildRequest, browserTimezone, type RightNowState } from '@/lib/rightNow';

const chip = (on: boolean) =>
  `min-h-11 rounded-full border px-4 py-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-outline bg-surface text-on-surface hover:bg-surface-variant'}`;

export function RightNowCard() {
  const [state, setState] = useState<RightNowState>(initialRightNow);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const router = useRouter();
  const submit = async () => {
    if (!canSubmit(state) || busy) return;
    setBusy(true); setError('');
    try {
      const run = (await recommendations.create(buildRequest(state, browserTimezone()))).data;
      storeSuggestions(run);
      router.push('/suggestions');
    } catch (e) { setError(suggestionErrorMessage(e, 'create')); setBusy(false); }
  };
  return (
    <section id="right-now" aria-labelledby="right-now-heading" className="space-y-5 rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
      <div>
        <h2 id="right-now-heading" className="text-2xl font-semibold">Right now</h2>
        <p className="text-muted-foreground">Get a few activities that fit this moment.</p>
      </div>
      <fieldset className="space-y-3">
        <legend id="feeling-legend" className="font-medium">How are you feeling right now?</legend>
        <div role="group" aria-labelledby="feeling-legend" className="flex flex-wrap gap-2">
          {FEELINGS.map(f => (
            <button key={f.value} type="button" aria-pressed={state.feeling === f.value} data-chip="feeling" className={chip(state.feeling === f.value)}
              onClick={() => setState(s => ({ ...s, feeling: toggle(s.feeling, f.value) }))}>{f.label}</button>
          ))}
        </div>
        <button type="button" aria-pressed={state.distress} data-chip="distress" className={`${chip(state.distress)} w-full sm:w-auto`}
          onClick={() => setState(s => ({ ...s, distress: !s.distress }))}>{HARD_TO_COPE_LABEL}</button>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset>
          <legend id="energy-legend" className="mb-2 text-sm font-medium">Energy <span className="font-normal text-muted-foreground">(optional)</span></legend>
          <div role="group" aria-labelledby="energy-legend" className="flex flex-wrap gap-2">
            {ENERGY_OPTIONS.map(o => <button key={o.value} type="button" aria-pressed={state.energy === o.value} data-chip="energy" className={chip(state.energy === o.value)} onClick={() => setState(s => ({ ...s, energy: toggle(s.energy, o.value) }))}>{o.label}</button>)}
          </div>
        </fieldset>
        <fieldset>
          <legend id="time-legend" className="mb-2 text-sm font-medium">Time <span className="font-normal text-muted-foreground">(optional)</span></legend>
          <div role="group" aria-labelledby="time-legend" className="flex flex-wrap gap-2">
            {TIME_OPTIONS.map(o => <button key={o.value} type="button" aria-pressed={state.minutes === o.value} data-chip="time" className={chip(state.minutes === o.value)} onClick={() => setState(s => ({ ...s, minutes: toggle(s.minutes, o.value) }))}>{o.label}</button>)}
          </div>
        </fieldset>
      </div>
      <div className="space-y-2">
        <Button className="min-h-11 w-full sm:w-auto" disabled={!canSubmit(state) || busy} aria-busy={busy} onClick={submit}>{busy ? 'Finding suggestions…' : 'Show suggestions'}</Button>
        {!canSubmit(state) && <p className="text-sm text-muted-foreground">Choose how you feel, or “{HARD_TO_COPE_LABEL}”.</p>}
        {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
      </div>
    </section>
  );
}
