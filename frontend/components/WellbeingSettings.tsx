'use client';

import { useEffect, useState } from 'react';
import {
  Check, ChevronDown, Globe2, Headphones, Languages, Leaf, MessageCircle,
  Moon, PersonStanding, ShieldCheck, SlidersHorizontal, Sparkles, Type, Wind,
  type LucideIcon,
} from 'lucide-react';
import { useApplyAccessibilityPreferences } from '@/components/providers/AccessibilityProvider';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { userMessage, wellbeing, type Preferences } from '@/lib/wellbeing';
import { watchConsentUpdates } from '@/lib/consentUpdates';

const activities = [
  { value: 'audio', label: 'Audio', icon: Headphones, color: 'bg-primary-container text-primary' },
  { value: 'breathing', label: 'Breathing', icon: Wind, color: 'bg-secondary-container text-secondary' },
  { value: 'meditation', label: 'Meditation', icon: Leaf, color: 'bg-tertiary-container text-tertiary' },
  { value: 'sleep', label: 'Sleep', icon: Moon, color: 'bg-surface-variant text-primary' },
];

const modes = [
  { value: 'self_guided', label: 'Self-guided', icon: PersonStanding, color: 'bg-secondary-container text-secondary' },
  { value: 'conversation', label: 'Conversation', icon: MessageCircle, color: 'bg-primary-container text-primary' },
];

const accessibility = [
  { key: 'reduceMotion', title: 'Reduce motion', description: 'Limit animations and transitions.', icon: Sparkles },
  { key: 'largeText', title: 'Larger text', description: 'Increase text size across MindHaven.', icon: Type },
] as const;

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });
const languages = ['ar', 'as', 'bn', 'zh', 'en', 'fr', 'de', 'gu', 'hi', 'id', 'it', 'ja', 'kn', 'ko', 'ml', 'mr', 'ne', 'or', 'pa', 'pt', 'ru', 'es', 'ta', 'te', 'ur'];
const zones = ['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])];

function displayValue(kind: 'language' | 'timezone', value: string) {
  if (kind === 'language') {
    try { return languageNames.of(value) || value; } catch { return value; }
  }
  if (value === 'Asia/Calcutta' || value === 'Asia/Kolkata') return 'Kolkata (UTC+5:30)';
  if (value === 'UTC') return 'UTC';
  const [region, ...city] = value.replaceAll('_', ' ').split('/');
  return city.length ? city.join(' / ') + ' · ' + region : value;
}

// Keep existing codes, including regional language tags and older timezone aliases.
function regionOptions(kind: 'language' | 'timezone', saved: string) {
  const values = kind === 'language' ? languages : zones;
  const codes = [...new Set([saved, ...values])];
  const unique = new Map<string, string>();
  for (const code of codes) {
    const label = displayValue(kind, code);
    if (!unique.has(label)) unique.set(label, code);
  }
  return [...unique].sort(([a], [b]) => a.localeCompare(b, 'en'));
}

function RegionField({ kind, value, onChange }: {
  kind: 'language' | 'timezone';
  value: string;
  onChange: (value: string) => void;
}) {
  const [options] = useState(() => regionOptions(kind, value));
  const [custom, setCustom] = useState(false);
  const label = kind === 'language' ? 'Language' : 'Time zone';
  const Icon = kind === 'language' ? Languages : Globe2;
  return (
    <div className="min-w-0">
      <label htmlFor={kind} className="text-sm font-semibold">{label}</label>
      <div className="relative mt-2">
        <Icon size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-primary" />
        <select id={kind} className="min-h-12 w-full appearance-none truncate rounded-2xl border border-border bg-surface pl-11 pr-10 hover:border-primary"
          value={custom ? '' : value} onChange={event => {
            const code = event.target.value;
            setCustom(!code);
            onChange(code);
          }}>
          {options.map(([name, code]) => <option key={code} value={code}>{name}</option>)}
          <option value="">Other…</option>
        </select>
        <ChevronDown size={17} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
      </div>
      {custom && (
        <label className="mt-3 block text-sm">
          {kind === 'language' ? 'Language code' : 'Time zone identifier'}
          <input required className="mt-1 block w-full rounded-2xl border" value={value}
            onChange={event => onChange(event.target.value)} placeholder={kind === 'language' ? 'en-GB' : 'Asia/Kolkata'} />
        </label>
      )}
    </div>
  );
}

function Choices({ title, options, selected, onChange }: {
  title: string;
  options: { value: string; label: string; icon: LucideIcon; color: string }[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 font-semibold">{title}</legend>
      <div className={'grid grid-cols-2 gap-2 sm:gap-3 ' + (options.length === 4 ? 'md:grid-cols-4' : '')}>
        {options.map(({ value, label, icon: Icon, color }) => {
          const checked = selected.includes(value);
          return (
            <label key={value} className="relative cursor-pointer has-[:disabled]:cursor-wait">
              <input type="checkbox" className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0" checked={checked}
                onChange={() => onChange(checked ? selected.filter(x => x !== value) : [...selected, value])} />
              <span className="flex h-full flex-col items-start gap-2 rounded-2xl border p-2.5 sm:p-3 transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary-container/40 peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 xl:flex-row xl:items-center xl:gap-3">
                <span className={'grid size-9 shrink-0 place-items-center rounded-xl ' + color}>
                  <Icon size={19} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{label}</span>
                <span aria-hidden="true" className={'absolute right-3 top-4 grid size-5 shrink-0 place-items-center rounded-[6px] border xl:static ' +
                  (checked ? 'border-primary bg-primary text-on-primary' : 'border-outline bg-card')}>
                  {checked && <Check size={14} strokeWidth={3} />}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function PreferencesForm({ initial }: { initial: Preferences }) {
  const applyAccessibility = useApplyAccessibilityPreferences();
  const [prefs, setPrefs] = useState(initial);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  function change(updates: Partial<Preferences>) {
    setStatus('');
    setPrefs(current => ({ ...current, ...updates }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(prefs.language) || prefs.language.length > 35) {
      setStatus('Enter a language code such as en or en-GB.');
      return;
    }
    try { new Intl.DateTimeFormat('en', { timeZone: prefs.timezone }); }
    catch { setStatus('Choose a valid time zone or enter a name such as Asia/Kolkata.'); return; }
    setSaving(true);
    setStatus('');
    try {
      const { data } = await wellbeing.savePreferences(prefs, () => setStatus('Reconnecting…'));
      setPrefs(data);
      applyAccessibility(data.accessibility);
      setStatus('Preferences saved.');
    } catch (error) { setStatus(userMessage(error)); }
    finally { setSaving(false); }
  }

  return (
    <form onSubmit={save}>
      <fieldset disabled={saving} className="min-w-0 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <RegionField kind="language" value={prefs.language} onChange={language => change({ language })} />
          <RegionField kind="timezone" value={prefs.timezone} onChange={timezone => change({ timezone })} />
        </div>
        <div className="space-y-5 border-y py-6">
          <Choices title="Activity types" options={activities} selected={prefs.activityTypes} onChange={activityTypes => change({ activityTypes })} />
          <Choices title="Support modes" options={modes} selected={prefs.supportModes} onChange={supportModes => change({ supportModes })} />
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">Accessibility</legend>
          <div className="divide-y rounded-2xl bg-surface-container-low px-4">
            {accessibility.map(({ key, title, description, icon: Icon }) => (
              <div key={key} className="flex items-center gap-3 py-3">
                <Icon className="shrink-0 text-primary" size={19} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label className="cursor-pointer text-sm font-semibold" htmlFor={key}>{title}</label>
                  <p id={key + '-hint'} className="text-body-sm text-muted-foreground">{description}</p>
                </div>
                <Switch id={key} aria-describedby={key + '-hint'} disabled={saving} checked={!!prefs.accessibility[key]}
                  onCheckedChange={checked => change({ accessibility: { ...prefs.accessibility, [key]: checked } })} />
              </div>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <p role="status" className="mr-auto text-sm font-medium">{status}</p>
          <Button type="submit" className="w-full sm:w-auto" loading={saving}>
            <Check aria-hidden="true" />{saving ? 'Saving…' : 'Save preferences'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

export function WellbeingSettings() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [loadStatus, setLoadStatus] = useState('Loading preferences…');
  const [consents, setConsents] = useState<Record<string, boolean> | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    const stop = watchConsentUpdates({
      windowTarget: window, documentTarget: document,
      load: async () => (await wellbeing.consents(() => setStatus('Reconnecting…'))).data,
      apply: values => { setConsents(values); setStatus(''); },
      fail: error => { setConsents(null); setStatus(userMessage(error)); },
    });
    wellbeing.preferences(() => setLoadStatus('Reconnecting…'))
      .then(result => { if (mounted) setPrefs(result.data); })
      .catch(error => { if (mounted) setLoadStatus(userMessage(error)); });
    return () => { mounted = false; stop(); };
  }, []);

  async function updateConsent(purpose: 'voice_processing' | 'personalized_recommendations', granted: boolean) {
    setBusy(true);
    try {
      await wellbeing.consent(purpose, granted, () => setStatus('Reconnecting…'));
      setConsents(current => ({ ...current, [purpose]: granted }));
      setStatus('Your choice was saved.');
    } catch (error) { setStatus(userMessage(error)); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="preferences-title" className="space-y-5 rounded-xl border bg-card p-4 shadow-soft sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-container text-primary"><SlidersHorizontal aria-hidden="true" /></span>
          <div>
            <h2 id="preferences-title" className="text-xl font-bold">Wellbeing preferences</h2>
            <p className="text-body-sm text-muted-foreground">Choose any activities and support modes you’d like to try.</p>
          </div>
        </div>
        {prefs ? <PreferencesForm initial={prefs} /> : <p role="status" className="text-muted-foreground">{loadStatus}</p>}
      </section>
      <section className="space-y-5 rounded-xl border bg-card p-4 sm:p-6">
        <h2 className="flex items-center gap-3 text-xl font-bold"><ShieldCheck className="text-primary" aria-hidden="true" /> Privacy &amp; consent</h2>
        {consents ? <>
          <div className="flex items-start justify-between gap-4">
            <div><label htmlFor="recommendations" className="font-medium">Personalised suggestions</label>
              <p className="text-sm text-muted-foreground">Use your history (mood check-ins, the activities you do and the feedback you give) to personalise suggestions. When this is off, suggestions use only what you tell us in the moment and your settings.</p>
            </div>
            <Switch id="recommendations" disabled={!prefs || busy} checked={!!consents.personalized_recommendations}
              onCheckedChange={v => updateConsent('personalized_recommendations', v)} />
          </div>
          <div className="flex items-start justify-between gap-4">
            <div><label htmlFor="voice-consent" className="font-medium">Voice processing</label>
              <p className="text-sm text-muted-foreground">Allow audio to be sent to our speech provider when you use voice features.</p>
            </div>
            <Switch id="voice-consent" disabled={!prefs || busy} checked={!!consents.voice_processing}
              onCheckedChange={v => updateConsent('voice_processing', v)} />
          </div>
        </> : <p className="text-muted-foreground">Consent status unavailable or loading.</p>}
        <p role="status" className="text-sm empty:hidden">{status}</p>
      </section>
    </div>
  );
}
