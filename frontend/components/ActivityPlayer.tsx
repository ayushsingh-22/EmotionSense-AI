'use client';
// Shared activity player (Library + Suggestions). Start always responds: a loading state while
// starting and a visible error next to the button for every failure (playback resolution,
// session start, media load, and an explicitly handled audio.play() rejection).
import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, Repeat, RotateCcw, RotateCw, Square, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { wellbeing, userMessage } from '@/lib/wellbeing';
import { getBackendAuthToken } from '@/lib/api';
import { createPlayTracker, defaultLoop } from '@/lib/loopPlayback';
import { startActivity, playAudio, StartError, MEDIA_ERROR_MESSAGE, AUTOPLAY_BLOCKED_MESSAGE, UNAVAILABLE_MESSAGE } from '@/lib/activityStart';

export type PlayerContent = { id: string; title: string; type: string; durationSeconds: number | null; hasAudio: boolean };
type Props = {
  content: PlayerContent;
  /** Creates the activity session and returns its id (Library: POST activity-sessions; Suggestions: selection). */
  startSession: () => Promise<string>;
  /** Optional mapper for session-start failures (e.g. an expired suggestion). */
  sessionError?: (error: unknown) => string;
  startLabel?: string;
  compact?: boolean;
  onFinished?: (status: 'completed' | 'abandoned') => void;
};
const field = 'rounded-2xl border bg-card p-2';
const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
// Decorative rhythm behind the seek thumb. Playback position comes from the audio element.
const bars = Array.from({ length: 48 }, (_, i) =>
  Math.round(6 + Math.abs(Math.sin(i * .31) * Math.cos(i * 1.3)) * 28));
const iconButton = 'inline-grid size-11 shrink-0 place-items-center rounded-full hover:bg-primary-container hover:text-primary';

function LoopControl({ loop, change }: { loop: boolean; change: (value: boolean) => void }) {
  return (
    <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-primary">
      <input type="checkbox" checked={loop} onChange={e => change(e.target.checked)} className="sr-only" />
      <Repeat size={17} aria-hidden="true" /> Loop
      <span aria-hidden="true" className={'flex w-9 rounded-full p-1 ' + (loop ? 'bg-primary' : 'bg-muted-foreground')}>
        <span className={'size-3.5 rounded-full bg-card transition-transform ' + (loop ? 'translate-x-3.5' : '')} />
      </span>
    </label>
  );
}

export function ActivityPlayer({ content, startSession, sessionError, startLabel = 'Start activity', compact = false, onFinished }: Props) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'playing' | 'feedback' | 'done'>('idle');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loop, setLoop] = useState(defaultLoop(content.type));
  const [before, setBefore] = useState(''), [after, setAfter] = useState(''), [sending, setSending] = useState(false);
  const active = useRef<string | null>(null), finished = useRef<string | null>(null), audio = useRef<HTMLAudioElement | null>(null);
  const access = useRef<string | null>(null), tracker = useRef(createPlayTracker()), length = useRef(Number.NaN);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [ending, setEnding] = useState(false);
  const mounted = useRef(false);
  const outcome = () => tracker.current.stopOutcome(length.current);

  // Pause other cards without discarding their place or feedback.
  useEffect(() => {
    mounted.current = true;
    const pauseOther = (event: Event) => {
      if (audio.current && (event as CustomEvent).detail !== audio.current) audio.current.pause();
    };
    window.addEventListener('mindhaven:playing', pauseOther);
    return () => {
      mounted.current = false;
      window.removeEventListener('mindhaven:playing', pauseOther);
    };
  }, []);

  // Leaving the page or switching activity never strands a "started" session.
  useEffect(() => () => { const id = active.current; if (id) { active.current = null; void wellbeing.finish(id, tracker.current.stopOutcome(length.current)).catch(() => {}); } }, []);
  useEffect(() => {
    const onPageHide = () => {
      const id = active.current; if (!id || !access.current) return; active.current = null;
      const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
      void fetch(`${base}/api/me/activity-sessions/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${access.current}` }, body: JSON.stringify({ status: tracker.current.stopOutcome(length.current) }), keepalive: true }).catch(() => {});
    };
    window.addEventListener('pagehide', onPageHide); return () => window.removeEventListener('pagehide', onPageHide);
  }, []);
  // Explicit play(): autoplay rejection shows a notice instead of failing silently.
  useEffect(() => {
    if (!url) return;
    void playAudio(audio.current).then(result => {
      if (result === 'blocked') setNotice(AUTOPLAY_BLOCKED_MESSAGE);
      else if (result === 'failed') setError(MEDIA_ERROR_MESSAGE);
    });
  }, [url]);

  const begin = async () => {
    if (phase === 'starting' || phase === 'playing') return;
    setPhase('starting'); setError(''); setNotice('');
    try {
      const started = await startActivity({ hasAudio: content.hasAudio, resolve: async () => (await wellbeing.playback(content.id)).data.url, startSession, sessionError });
      access.current = await getBackendAuthToken().catch(() => null);
      if (!mounted.current) {
        await wellbeing.finish(started.sessionId, 'abandoned');
        return;
      }
      setBefore(''); setAfter(''); setPlaying(false); setDuration(0); setElapsed(0);
      tracker.current = createPlayTracker(); length.current = Number.NaN;
      active.current = started.sessionId; finished.current = null;
      setUrl(started.url); setPhase('playing');
    } catch (e) {
      setError(e instanceof StartError ? e.message : 'Something went wrong. Please try again.'); setPhase('idle');
    }
  };
  const finish = async (status: 'completed' | 'abandoned') => {
    const id = active.current; if (!id) return;
    active.current = null; setEnding(true); setError(""); audio.current?.pause();
    try { await wellbeing.finish(id, status); finished.current = id; setUrl(''); setNotice(''); setPhase('feedback'); onFinished?.(status); }
    catch (e) { active.current = id; setError(userMessage(e)); }
    finally { setEnding(false); }
  };
  const send = async (helpfulness: string) => {
    if (!finished.current || sending) return;
    setSending(true); setError('');
    try { await wellbeing.feedback(finished.current, { helpfulness, beforeMoodScore: before ? Number(before) : null, afterMoodScore: after ? Number(after) : null }); finished.current = null; setPhase('done'); }
    catch (e) { setError(userMessage(e)); } finally { setSending(false); }
  };
  const invalidScore = [before, after].some(v => v !== '' && (!Number.isInteger(Number(v)) || Number(v) < 1 || Number(v) > 10));

  function seek(seconds: number) {
    if (!audio.current || !duration) return;
    const target = Math.min(duration, Math.max(0, seconds));
    audio.current.currentTime = target;
    tracker.current.update(target, duration, true);
    setElapsed(target);
  }

  async function togglePlayback() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) return player.pause();
    setError('');
    const result = await playAudio(player);
    if (result === 'blocked') setNotice(AUTOPLAY_BLOCKED_MESSAGE);
    if (result === 'failed') setError(MEDIA_ERROR_MESSAGE);
  }

  const total = duration || content.durationSeconds || 0;
  const progress = total ? elapsed / total * 100 : 0;
  return (
    <div className="space-y-3" data-player={content.id}>
      {!content.hasAudio && <p className="text-sm text-muted-foreground">{UNAVAILABLE_MESSAGE}</p>}
      {phase === 'playing' && url ? (
        <div className="min-w-0 rounded-2xl border bg-card p-3 text-on-surface" role="group" aria-label={content.title + ' player'}>
          <audio ref={audio} loop={loop} src={url} muted={muted}
            onLoadedMetadata={e => {
              const player = e.currentTarget;
              player.volume = volume;
              if (Number.isFinite(player.duration)) {
                length.current = player.duration;
                setDuration(player.duration);
              }
            }}
            onTimeUpdate={e => {
              const player = e.currentTarget;
              tracker.current.update(player.currentTime, player.duration, player.seeking);
              setElapsed(player.currentTime);
            }}
            onPause={() => setPlaying(false)}
            onPlaying={e => {
              window.dispatchEvent(new CustomEvent('mindhaven:playing', { detail: e.currentTarget }));
              setNotice(''); setPlaying(true);
            }}
            onError={() => setError(MEDIA_ERROR_MESSAGE)}
            onEnded={() => void finish('completed')} />
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-body-sm font-medium text-primary">
              <span aria-hidden="true" className="equalizer" data-playing={playing}><i /><i /><i /><i /><i /></span>
              {playing ? 'Playing' : 'Paused'}
            </span>
            <LoopControl loop={loop} change={setLoop} />
          </div>
          <div className="relative">
            <div aria-hidden="true" className="absolute inset-x-2 inset-y-0 flex items-center gap-0.5">
              {bars.map((height, index) => (
                <span key={index} className={'flex-1 rounded-full ' + (index / bars.length * 100 < progress ? 'bg-primary' : 'bg-primary/30')} style={{ height }} />
              ))}
            </div>
            <input className="audio-track" type="range" min="0" max={total} step="1" value={Math.min(elapsed, total)}
              aria-label="Playback position" aria-valuetext={clock(elapsed) + ' of ' + clock(total)}
              disabled={!duration || ending} onChange={e => seek(Number(e.target.value))}
            />
          </div>
          <div aria-hidden="true" className="-mt-1 flex justify-between text-label-sm tabular-nums text-muted-foreground">
            <span>{clock(elapsed)}</span><span>{clock(total)}</span>
          </div>
          <div className="flex items-center justify-center gap-3 py-2">
            <button type="button" className={iconButton} disabled={!duration || ending} aria-label="Back 10s" onClick={() => seek(elapsed - 10)}>
              <RotateCcw size={21} /><span aria-hidden="true" className="text-xs">10s</span>
            </button>
            <button type="button" disabled={ending} className="grid size-14 place-items-center rounded-full bg-primary text-on-primary shadow-soft hover:bg-primary/90"
              aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlayback}>
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <button type="button" className={iconButton} disabled={!duration || ending} aria-label="Forward 10s" onClick={() => seek(elapsed + 10)}>
              <RotateCw size={21} /><span aria-hidden="true" className="text-xs">10s</span>
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" className={iconButton} aria-label={muted || !volume ? 'Unmute' : 'Mute'} onClick={() => {
              if (!volume && audio.current) { audio.current.volume = 1; setVolume(1); setMuted(false); }
              else setMuted(!muted);
            }}>
              {muted || !volume ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input aria-label="Volume" className="min-h-11 w-full min-w-0 accent-primary" type="range" min="0" max="100"
              value={muted ? 0 : Math.round(volume * 100)} onChange={e => {
                const next = Number(e.target.value) / 100;
                if (audio.current) audio.current.volume = next;
                setMuted(false); setVolume(next);
              }} />
          </div>
          <Button type="button" variant="ghost" disabled={ending} className="w-full text-sm" onClick={() => finish(outcome())}>
            <Square size={14} aria-hidden="true" />Stop activity
          </Button>
        </div>
      ) : (phase === 'idle' || phase === 'starting') && content.hasAudio && (
        <>
          {!compact && <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
            <LoopControl loop={loop} change={setLoop} />
            <span className="text-muted-foreground">{loop ? 'Repeats until stopped' : 'Plays once'}</span>
          </div>}
          <Button onClick={begin} disabled={phase === 'starting'} aria-busy={phase === 'starting'} className="w-full">
            <Play fill="currentColor" aria-hidden="true" /><span>{phase === 'starting' ? 'Starting…' : startLabel}</span>
          </Button>
        </>
      )}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {phase === 'feedback' && (
        <div className="space-y-3 rounded-2xl bg-card p-4 text-on-surface">
          <h3 className="font-semibold">Did this help?</h3>
          <p className="text-sm text-muted-foreground">You can skip this question.</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Before (1–10)<input className={`${field} mt-1 block w-full`} type="number" min="1" max="10" value={before} onChange={e => setBefore(e.target.value)} /></label>
            <label className="text-sm">After (1–10)<input className={`${field} mt-1 block w-full`} type="number" min="1" max="10" value={after} onChange={e => setAfter(e.target.value)} /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            {['better', 'same', 'worse', 'skipped'].map(x => <Button key={x} variant="outline" disabled={invalidScore || sending} onClick={() => send(x)}>{x === 'skipped' ? 'Skip' : x[0].toUpperCase() + x.slice(1)}</Button>)}
          </div>
        </div>
      )}
      {phase === 'done' && <div className="grid gap-2">
        <p role="status" className="flex items-center gap-2 text-sm"><Check size={16} /> Session finished</p>
        <Button onClick={begin}><RotateCcw /> Play again</Button>
      </div>}
    </div>
  );
}
