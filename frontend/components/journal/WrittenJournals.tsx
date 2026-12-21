'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, CalendarDays, ChevronDown, Feather, Maximize2, Minimize2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HistoryRange } from '@/components/HistoryRange';
import { bytes, dateRange, userMessage, wellbeing, type Journal } from '@/lib/wellbeing';

const prompts = [
  'What moment from today is still on your mind?',
  'What would you say to a friend who felt the way you do?',
  'What did you need today that you could ask for tomorrow?',
  'What helped you feel a little more like yourself?',
  'What would you like to leave on this page?',
];

export function WrittenJournals() {
  const [range, setRange] = useState(dateRange);
  const [entries, setEntries] = useState<Journal[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [prompt, setPrompt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState('');
  const [listStatus, setListStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  const editor = useRef<HTMLTextAreaElement>(null);
  const size = bytes(body);
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const invalid = !body.trim() || size > 6000 || [...title].length > 200;

  const load = useCallback(async (cursor?: string) => {
    const version = ++latest.current;
    return wellbeing.journals({ ...range, ...(cursor ? { cursor } : {}) }).then(page => {
      if (latest.current !== version) return;
      setEntries(old => cursor ? [...old, ...page.data] : page.data);
      setNext(page.nextCursor);
      setListStatus('');
    }, error => {
      if (latest.current === version) setListStatus(userMessage(error));
    });
  }, [range]);
  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditing(null); setTitle(''); setBody(''); setStatus(''); setExpanded(false);
  }
  async function save() {
    if (invalid || busy) return;
    setBusy(true);
    try {
      const value = { title: title || null, body };
      if (editing) await wellbeing.editJournal(editing, value);
      else await wellbeing.addJournal(value);
      reset();
      setStatus('Entry saved.');
      void load();
    } catch (error) { setStatus(userMessage(error)); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!window.confirm('Delete this entry?')) return;
    try {
      await wellbeing.deleteJournal(id);
      if (editing === id) reset();
      void load();
      setStatus('Entry deleted.');
    } catch (error) { setListStatus(userMessage(error)); }
  }
  function edit(entry: Journal) {
    if ((body || title) && !window.confirm('Replace your unsaved text with this entry?')) return;
    setEditing(entry.id); setTitle(entry.title || ''); setBody(entry.body); setStatus('');
    editor.current?.focus();
  }

  return (
    <section className="mb-10 space-y-7">
      <div className="overflow-hidden rounded-xl border bg-card shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-primary-container/50 px-5 py-4 sm:px-7">
          <div className="min-w-0 flex-1">
            <p className="mb-1 flex items-center gap-2 text-label-md text-primary"><Feather aria-hidden="true" size={16} /> Writing prompt</p>
            <p aria-live="polite" className="display-face text-lg font-medium sm:text-xl">{prompts[prompt]}</p>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button variant="ghost" disabled={busy} onClick={() => setPrompt((prompt + 1) % prompts.length)}>
              <RefreshCw aria-hidden="true" /> Next prompt
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => {
              setBody(old => (old ? old + '\n\n' : '') + prompts[prompt] + '\n');
              setStatus('');
              requestAnimationFrame(() => { const input = editor.current; if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); } });
            }}><Plus aria-hidden="true" /> Use prompt</Button>
          </div>
        </div>

        <div className="space-y-3 p-5 sm:p-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold"><BookOpen aria-hidden="true" size={18} />{editing ? 'Edit entry' : 'Written by you'}</h2>
            <Button variant="ghost" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}{expanded ? 'Shrink' : 'Expand'}
            </Button>
          </div>
          <input aria-label="Title (optional)" placeholder="Title (optional)" disabled={busy} className="display-face w-full rounded-none border-b bg-transparent px-0 py-3 text-2xl font-medium placeholder:text-muted-foreground"
            maxLength={200} value={title} onChange={e => { setTitle(e.target.value); setStatus(''); }} />
          <textarea aria-label="Entry" disabled={busy} ref={editor} rows={expanded ? 16 : 6}
            className="journal-paper block w-full resize-y rounded-none bg-transparent px-0 py-0 text-lg leading-9 placeholder:text-muted-foreground"
            placeholder="Start writing here…" aria-describedby="journal-size" aria-invalid={size > 6000}
            value={body} onChange={e => { setBody(e.target.value); setStatus(''); }} />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span id="journal-size" className={'text-sm ' + (size > 6000 ? 'text-error' : 'text-muted-foreground')}>
              {words} {words === 1 ? 'word' : 'words'} · {size} / 6000 bytes
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <p role="status" className="text-sm">{status}</p>
              {editing && <Button variant="outline" disabled={busy} onClick={reset}>Cancel</Button>}
              <Button disabled={busy || invalid} onClick={save}><Feather aria-hidden="true" />{busy ? 'Saving…' : editing ? 'Save changes' : 'Add entry'}</Button>
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display-face text-2xl font-semibold">Your entries</h2>
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-primary">
            <CalendarDays size={17} aria-hidden="true" /> Filter by date <ChevronDown size={16} className="group-open:rotate-180" aria-hidden="true" />
          </summary>
          <HistoryRange range={range} onChange={value => { setListStatus('Loading entries…'); setRange(value); }} />
        </details>
      </div>
      {listStatus ? <p role="status">{listStatus}</p> : !entries.length ? (
        <p className="text-muted-foreground">No written entries in this date range yet.</p>
      ) : (
        <ul className="space-y-3">
          {entries.map(entry => (
            <li key={entry.id} className="rounded-2xl border bg-card px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <time className="text-sm text-muted-foreground">{new Date(entry.createdAt).toLocaleString()}</time>
                <div className="flex">
                  <Button disabled={busy || editing === entry.id} variant="text" onClick={() => edit(entry)}><Pencil aria-hidden="true" /> Edit</Button>
                  <Button disabled={busy} variant="ghost" className="text-error" onClick={() => remove(entry.id)}><Trash2 aria-hidden="true" /> Delete</Button>
                </div>
              </div>
              <h3 className="mb-2 break-words text-title-lg">{entry.title || 'Untitled'}</h3>
              <p className="whitespace-pre-wrap break-words leading-relaxed">{entry.body}</p>
            </li>
          ))}
        </ul>
      )}
      {next && !listStatus && <Button variant="outline" onClick={() => { setListStatus("Loading more…"); void load(next); }}>Load more</Button>}
    </section>
  );
}
