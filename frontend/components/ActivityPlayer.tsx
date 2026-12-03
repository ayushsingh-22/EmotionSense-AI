'use client';
// Shared activity player (Library + Suggestions). Start always responds: a loading state while
// starting and a visible error next to the button for every failure (playback resolution,
// session start, media load, and an explicitly handled audio.play() rejection).
import { useEffect, useRef, useState } from 'react';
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
const field = 'rounded-md border bg-background p-2';

export function ActivityPlayer({ content, startSession, sessionError, startLabel = 'Start activity', compact = false, onFinished }: Props) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'playing' | 'feedback' | 'done'>('idle');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loop, setLoop] = useState(defaultLoop(content.type));
  const [before, setBefore] = useState(''), [after, setAfter] = useState(''), [sending, setSending] = useState(false);
  const active = useRef<string | null>(null), finished = useRef<string | null>(null), audio = useRef<HTMLAudioElement | null>(null);
  const access = useRef<string | null>(null), tracker = useRef(createPlayTracker()), length = useRef(Number.NaN);
  const outcome = () => tracker.current.stopOutcome(length.current);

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
      tracker.current = createPlayTracker(); length.current = Number.NaN;
      active.current = started.sessionId; finished.current = null;
      setUrl(started.url); setPhase('playing');
    } catch (e) {
      setError(e instanceof StartError ? e.message : 'Something went wrong. Please try again.'); setPhase('idle');
    }
  };
  const finish = async (status: 'completed' | 'abandoned') => {
    const id = active.current; if (!id) return;
    active.current = null; audio.current?.pause();
    try { await wellbeing.finish(id, status); finished.current = id; setUrl(''); setNotice(''); setPhase('feedback'); onFinished?.(status); }
    catch (e) { active.current = id; setError(userMessage(e)); }
  };
  const send = async (helpfulness: string) => {
    if (!finished.current || sending) return;
    setSending(true); setError('');
    try { await wellbeing.feedback(finished.current, { helpfulness, beforeMoodScore: before ? Number(before) : null, afterMoodScore: after ? Number(after) : null }); finished.current = null; setPhase('done'); }
    catch (e) { setError(userMessage(e)); } finally { setSending(false); }
  };
  const invalidScore = [before, after].some(v => v !== '' && (!Number.isInteger(Number(v)) || Number(v) < 1 || Number(v) > 10));

  return (
    <div className="space-y-3" data-player={content.id}>
      {!content.hasAudio && <p className="text-sm text-muted-foreground">{UNAVAILABLE_MESSAGE}</p>}
      {content.hasAudio && (phase === 'playing' || (!compact && (phase === 'idle' || phase === 'starting'))) && (
        <div className="rounded-xl border p-3">
          <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={loop} onChange={e => { setLoop(e.target.checked); if (audio.current) audio.current.loop = e.target.checked; }} />Loop</label>
          <p className="mt-1 text-sm text-muted-foreground">{loop ? 'Repeats until you stop. Counts as one activity, completed once it has played through at least once.' : 'Plays once and completes at the end.'}</p>
        </div>
      )}
      {phase === 'playing' && url ? (
        <>
          <audio ref={audio} controls loop={loop} src={url} className="w-full"
            onLoadedMetadata={e => { length.current = e.currentTarget.duration; }}
            onTimeUpdate={e => tracker.current.update(e.currentTarget.currentTime, e.currentTarget.duration, e.currentTarget.seeking)}
            onPlaying={() => setNotice('')}
            onError={() => setError(MEDIA_ERROR_MESSAGE)}
            onEnded={() => void finish('completed')} />
          <Button variant="outline" onClick={() => finish(outcome())}>Stop activity</Button>
        </>
      ) : (phase === 'idle' || phase === 'starting') && content.hasAudio && (
        <Button onClick={begin} disabled={phase === 'starting'} aria-busy={phase === 'starting'} className={compact ? "w-full bg-secondary text-on-secondary" : undefined}>{phase === 'starting' ? 'Starting…' : startLabel}</Button>
      )}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {phase === 'feedback' && (
        <div className="space-y-3 rounded-xl border p-4">
          <h3 className="font-semibold">Did this help?</h3>
          <p className="text-sm text-muted-foreground">You can skip this question.</p>
          <div className="flex flex-wrap gap-2">
            <label className="text-sm">Before (1–10)<input className={`${field} w-20`} type="number" min="1" max="10" value={before} onChange={e => setBefore(e.target.value)} /></label>
            <label className="text-sm">After (1–10)<input className={`${field} w-20`} type="number" min="1" max="10" value={after} onChange={e => setAfter(e.target.value)} /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            {['better', 'same', 'worse', 'skipped'].map(x => <Button key={x} variant="outline" disabled={invalidScore || sending} onClick={() => send(x)}>{x === 'skipped' ? 'Skip' : x[0].toUpperCase() + x.slice(1)}</Button>)}
          </div>
        </div>
      )}
      {phase === 'done' && <p role="status" className="text-sm">Thank you for sharing.</p>}
    </div>
  );
}
