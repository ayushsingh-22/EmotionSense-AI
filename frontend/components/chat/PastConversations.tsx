"use client";

import { useEffect, useRef, useState } from "react";
import { History, MoreHorizontal, Star } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { deleteChatSession, getChatSessions, updateChatSessionTitle } from "@/lib/api";
import type { ChatSession } from "@/lib/types";

import { inDemo } from "@/lib/demoSession";
const favoriteKey = inDemo() ? "demo-favorites" : "chat-sidebar-favs-v1";
type Session = ChatSession & { preview?: string; last_message?: string };

export function PastConversations({ userId, activeId, refresh, open, onOpenChange, busy, onResume, onNew, onDeleted }: {
  userId: string;
  activeId: string | null;
  refresh: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  onResume: (id: string) => void;
  onNew: () => void;
  onDeleted: (id: string) => void;
}) {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [action, setAction] = useState<{ kind: "rename" | "delete"; session: Session } | null>(null);
  const [name, setName] = useState("");
  const [working, setWorking] = useState(false);
  const [actionError, setActionError] = useState("");
  const returnFocus = useRef<HTMLElement | null>(null);
  const desktopSearch = useRef<HTMLInputElement>(null);
  const mobileSearch = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { setFavorites(JSON.parse((inDemo() ? sessionStorage : localStorage).getItem(favoriteKey) ?? "{}") ?? {}); } catch { /* Optional browser preferences. */ }
  }, []);

  useEffect(() => {
    let active = true;
    void getChatSessions().then(data => {
      if (active) {
        setSessions(data.sessions ?? []);
        setError("");
      }
    }).catch(() => { if (active) setError("Could not load past conversations."); });
    return () => { active = false; };
  }, [userId, refresh]);

  const search = query.trim().toLowerCase();
  const results = (sessions ?? []).filter(session => [session.session_title, session.preview, session.last_message]
    .some(value => value?.toLowerCase().includes(search)))
    .sort((a, b) => Number(Boolean(favorites[b.id])) - Number(Boolean(favorites[a.id])) ||
      Date.parse(b.updated_at) - Date.parse(a.updated_at));

  function toggleFavorite(id: string) {
    const next = { ...favorites, [id]: !favorites[id] };
    setFavorites(next);
    try { (inDemo() ? sessionStorage : localStorage).setItem(favoriteKey, JSON.stringify(next)); } catch { /* Keep the choice for this visit. */ }
  }

  async function confirmAction() {
    if (!action || working || (action.kind === "rename" && !name.trim())) return;
    setWorking(true);
    setActionError("");
    try {
      if (action.kind === "rename") {
        await updateChatSessionTitle(action.session.id, userId, name.trim());
        setSessions(current => current?.map(session => session.id === action.session.id ? { ...session, session_title: name.trim() } : session) ?? []);
      } else {
        await deleteChatSession(action.session.id, userId);
        setSessions(current => current?.filter(session => session.id !== action.session.id) ?? []);
        onDeleted(action.session.id);
      }
      setAction(null);
    } catch {
      setActionError(action.kind === "rename" ? "Could not rename the conversation." : "Could not delete the conversation.");
    } finally {
      setWorking(false);
    }
  }

  function list(mobile: boolean) {
    return (
      <div className="grid min-w-0 gap-3">
        <Input ref={mobile ? mobileSearch : desktopSearch} label="Search conversations" type="search"
          placeholder="Search conversations…" value={query} onChange={event => setQuery(event.target.value)} className="rounded-full" />
        <Button type="button" variant="outline" onClick={onNew} disabled={busy} className="justify-self-start">New conversation</Button>
        {error && <p role="alert" className="text-body-sm text-error">{error}</p>}
        {!error && !sessions && <p role="status" className="text-body-sm">Loading conversations…</p>}
        {sessions && results.length === 0 && <p className="text-body-sm text-on-surface-variant">{search ? "No matching conversations." : "No past conversations yet."}</p>}
        <ul aria-label="Conversations" className="grid min-w-0 gap-2">
          {results.map(session => {
            const title = session.session_title || "Conversation";
            const date = new Date(session.updated_at || session.created_at);
            const preview = session.preview || session.last_message;
            return (
              <li key={session.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start rounded-xl bg-surface-container-lowest p-2">
                <button type="button" onClick={() => onResume(session.id)} disabled={busy} aria-current={activeId === session.id ? "true" : undefined}
                  className="grid min-h-11 min-w-0 gap-1 rounded-lg px-2 py-1 text-left hover:bg-surface-container">
                  <span className="flex items-start gap-1 break-words text-label-lg">
                    {favorites[session.id] && <Star aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-primary" />}
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">{title}</span>
                  </span>
                  {Number.isFinite(date.getTime()) && <time dateTime={date.toISOString()} className="text-body-sm text-on-surface-variant">{date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time>}
                  {preview && <span className="line-clamp-2 break-words text-body-sm text-on-surface-variant">{preview}</span>}
                </button>
                <IconButton label={"Options for " + title} variant="text" aria-expanded={expanded === session.id}
                  disabled={busy} onClick={event => {
                    returnFocus.current = event.currentTarget;
                    setExpanded(current => current === session.id ? null : session.id);
                  }}><MoreHorizontal aria-hidden="true" /></IconButton>
                {expanded === session.id && (
                  <div className="col-span-2 flex flex-wrap gap-1 px-1">
                    <Button type="button" variant="text" size="sm" onClick={() => toggleFavorite(session.id)}>{favorites[session.id] ? "Remove favorite" : "Favorite"}</Button>
                    <Button type="button" variant="text" size="sm" onClick={() => { setName(title); setActionError(""); setAction({ kind: "rename", session }); }}>Rename</Button>
                    <Button type="button" variant="text" size="sm" onClick={() => { setActionError(""); setAction({ kind: "delete", session }); }}>Delete conversation</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <>
      <aside aria-label="Past conversations" className="hidden min-w-0 self-stretch rounded-xl bg-surface-container-low p-gutter-md lg:block">
        <h2 className="mb-4 text-headline-md">Past conversations</h2>
        {list(false)}
      </aside>
      <div className="absolute right-0 top-0 lg:hidden">
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetTrigger asChild><Button type="button" variant="ghost" aria-label="Past conversations" className="bg-surface-container-low"><History aria-hidden="true" /> Past</Button></SheetTrigger>
          <SheetContent title="Past conversations" description="Find a conversation or start a new one.">{list(true)}</SheetContent>
        </Sheet>
      </div>
      <Dialog open={Boolean(action)} onOpenChange={value => { if (!value && !working) setAction(null); }}>
        <DialogContent title={action?.kind === "rename" ? "Rename conversation" : "Delete conversation?"}
          description={action?.kind === "rename" ? "Choose a name that will help you find it." : "This permanently removes the conversation and its messages."}
          onCloseAutoFocus={event => {
            event.preventDefault();
            const target = returnFocus.current?.isConnected ? returnFocus.current : open ? mobileSearch.current : desktopSearch.current;
            target?.focus();
          }}>
          {action?.kind === "rename" && <Input label="Conversation name" value={name} onChange={event => setName(event.target.value)} maxLength={100} disabled={working} />}
          {actionError && <p role="alert" className="mt-2 text-body-sm text-error">{actionError}</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={working} onClick={() => setAction(null)}>Cancel</Button>
            <Button type="button" variant={action?.kind === "delete" ? "danger" : "primary"} loading={working} onClick={() => void confirmAction()}>
              {action?.kind === "rename" ? "Save name" : "Delete conversation"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
