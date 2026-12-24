"use client";

import { Fragment, lazy, Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mic, Sun } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useChat } from "@/contexts/ChatContext";
import { useTalkPreferences } from "@/store/talkPreferences";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { ToggleChip } from "@/components/ui/toggle-chip";
import { SupportBlock } from "@/components/recommendations/SupportBlock";
import { supportFor } from "../../../contracts/recommendationSafety.mjs";
import { ChatMessage } from "./ChatMessage";
import { PastConversations } from "./PastConversations";

const VoiceChat = lazy(() => import("./VoiceChatComponent").then(module => ({ default: module.VoiceChatComponent })));
const starters = ["My mind won't slow down", "Talk through today"];
type VoiceMessage = { metadata?: Record<string, unknown>; id?: string; transcript?: string; message?: string; timestamp?: string };

export function TalkHub() {
  const { user } = useAuth();
  const chat = useChat();
  const { currentSessionId, loadExistingSession } = chat;
  const preferences = useTalkPreferences(state => state.preferences);
  const overrides = useTalkPreferences(state => state.chatOverrides);
  const router = useRouter();
  const sessionParam = useSearchParams().get("sessionId");
  const loadedParam = useRef<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const keepAtBottom = useRef(true);
  const sending = useRef(false);
  const [mode, setMode] = useState<"text" | "voice">(preferences.defaultMode);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [pastOpen, setPastOpen] = useState(false);

  useEffect(() => {
    if (!sessionParam) loadedParam.current = null;
    else if (user?.id && loadedParam.current !== sessionParam) {
      loadedParam.current = sessionParam;
      void loadExistingSession(sessionParam);
    }
  }, [sessionParam, user?.id, loadExistingSession]);

  useEffect(() => {
    if (chat.messages.at(-1)?.metadata?.showSupport) return;
    if (keepAtBottom.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [chat.messages]);

  const sessionOverrides = currentSessionId ? overrides[currentSessionId] : undefined;
  const messages = chat.messages.filter(message => !sessionOverrides?.hiddenMessages?.includes(message.id));

  function resetComposer() {
    setDraft("");
    setHasFailed(false);
    setEditing(null);
    keepAtBottom.current = true;
  }

  async function send() {
    const text = draft.trim();
    if (!text || sending.current || chat.isLoading) return;
    sending.current = true;
    keepAtBottom.current = true;
    setHasFailed(false);
    try {
      if (await chat.sendMessage(text)) {
        setDraft(current => current.trim() === text ? "" : current);
        setEditing(null);
        setRefresh(value => value + 1);
      } else {
        setHasFailed(true);
      }
    } catch {
      setHasFailed(true);
    } finally {
      sending.current = false;
    }
  }

  async function resume(id: string) {
    if (sending.current) return;
    const loaded = await loadExistingSession(id);
    if (!loaded) return;
    resetComposer();
    setPastOpen(false);
    loadedParam.current = id;
    router.replace("/talk?sessionId=" + encodeURIComponent(id), { scroll: false });
  }

  function newConversation() {
    if (sending.current) return;
    resetComposer();
    setPastOpen(false);
    chat.setMessages([]);
    chat.setCurrentSessionId(null);
    router.replace("/talk", { scroll: false });
  }

  function receiveVoice(response: Record<string, unknown>) {
    const { sessionId, userMessage, aiResponse } = response as { sessionId?: string; userMessage?: VoiceMessage; aiResponse?: VoiceMessage };
    const rows = ([["user", userMessage], ["assistant", aiResponse]] as const).flatMap(([role, item]) => item ? [{
      id: item.id ?? crypto.randomUUID(),
      user_id: user?.id ?? "",
      session_id: sessionId ?? currentSessionId ?? "",
      role,
      metadata: item.metadata,
      message: item.transcript ?? item.message ?? "",
      content: item.transcript ?? item.message ?? "",
      created_at: item.timestamp ?? new Date().toISOString(),
    }] : []);
    chat.setMessages(current => [...current, ...rows]);
    if (sessionId) chat.setCurrentSessionId(sessionId);
    setRefresh(value => value + 1);
  }

  const firstName = (user?.name ?? "").trim().split(/\s+/)[0];
  const welcome = firstName && !firstName.includes("@") ? "Hi " + firstName + ". " : "";
  const voice = preferences.voiceEnabled && mode === "voice";

  return (
    <div className="relative grid min-w-0 gap-gutter-lg lg:min-h-[calc(100dvh-6vw)] lg:grid-cols-[minmax(0,1fr)_minmax(14rem,17rem)]">
      <section aria-label="Talk" className="flex min-w-0 flex-col gap-gutter-md">
        <div className="pr-[5.5rem] lg:pr-0">
          <PageHeader title="Talk with MindHaven" description="MindHaven is an AI companion, not a therapist." />
          <p className="-mt-3 text-body-sm text-on-surface-variant">Only you can see your conversations.</p>
        </div>
        <div ref={viewport} onScroll={event => {
          const target = event.currentTarget;
          keepAtBottom.current = target.scrollHeight - target.scrollTop - target.clientHeight < 120;
        }} className="min-w-0 flex-1 space-y-3 lg:max-h-[59dvh] lg:overflow-y-auto">
          {messages.length ? (
            <div role="log" aria-label="Conversation messages" className="space-y-3 p-1">
              {messages.map((message, index) => {
                const edited = sessionOverrides?.editedMessages?.[message.id];
                const text = edited ?? message.content ?? message.message ?? "";
                const support = supportFor({ distress: message.role === "assistant" && message.metadata?.showSupport === true });
                return <Fragment key={message.id}>
                  {support && <SupportBlock headingId={`talk-support-${index}`} support={support} autoFocus={index === messages.length - 1} />}
                  <ChatMessage id={message.id} role={message.role} message={text}
                    timestamp={message.created_at} isLoading={Boolean(message.isStreaming) && !text}
                    editable={message.role === "user" && !chat.isLoading} isEdited={Boolean(edited)}
                    isHighlighted={editing === message.id}
                    onEditRequest={() => { setEditing(message.id); setDraft(text); setMode("text"); }}
                  />
                </Fragment>;
              })}
            </div>
          ) : (
            <>
              <div className="flex min-w-0 items-start gap-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-container text-primary"><Sun className="size-5" aria-hidden="true" /></span>
                <Card className="grow p-4">
                  <p>{welcome}I’m here whenever you want to talk, vent, or untangle a thought. Take your time.</p>
                  <p className="mt-1 text-label-md text-on-surface-variant">MindHaven</p>
                </Card>
              </div>
              <EmptyState title="Nothing started yet"
                description="Type a few words, switch to Voice, or try a gentle starter."
                action={<div className="flex flex-wrap gap-2">{starters.map(prompt => (
                  <Button key={prompt} type="button" variant="secondary" size="sm" className="max-w-full whitespace-normal" onClick={() => {
                    setMode("text"); setDraft(prompt); setHasFailed(false); requestAnimationFrame(() => composer.current?.focus());
                  }}>{prompt}</Button>
                ))}</div>}
              />
            </>
          )}
        </div>

        <Card className="p-gutter-md">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Conversation mode" className="flex flex-wrap gap-1 rounded-full bg-surface-container-low p-1">
              <ToggleChip pressed={!voice} onClick={() => setMode("text")}>Text</ToggleChip>
              <ToggleChip pressed={voice} disabled={!preferences.voiceEnabled || chat.isLoading} onClick={() => setMode("voice")}>Voice</ToggleChip>
            </div>
            {!voice && preferences.voiceEnabled && (
              <Button variant="secondary" type="button" disabled={chat.isLoading} onClick={() => setMode("voice")}><Mic aria-hidden="true" /> Speak</Button>
            )}
          </div>
          {voice && user ? (
            <Suspense fallback={<p role="status">Loading voice controls…</p>}>
              <VoiceChat userId={user.id} sessionId={currentSessionId ?? undefined} ensureSessionReady={chat.ensureSessionReady}
                onMessageReceived={receiveVoice} disabled={chat.isLoading} />
            </Suspense>
          ) : (
            <form onSubmit={event => { event.preventDefault(); void send(); }} className="grid min-w-0 gap-2">
              {editing && <div className="flex flex-wrap items-center gap-2 text-body-sm"><span>Revising your previous message</span><Button type="button" variant="text" onClick={resetComposer}>Cancel</Button></div>}
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                <Textarea ref={composer} data-talk-focus label="Message" rows={2} className="rounded-xl bg-surface-container-low"
                  placeholder="Write what's on your mind…" value={draft} onChange={event => setDraft(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void send();
                    }
                  }} />
                <Button type="submit" disabled={!draft.trim()} loading={chat.isLoading}>Send</Button>
              </div>
              {hasFailed && <div className="flex flex-wrap items-center gap-2"><p role="alert" className="text-body-sm text-error">Message not sent — Retry. Check your conversation before retrying.</p><Button type="button" variant="outline" disabled={!draft.trim() || chat.isLoading} onClick={() => void send()}>Retry</Button></div>}
            </form>
          )}
        </Card>
      </section>

      {user && <PastConversations userId={user.id} activeId={currentSessionId} refresh={refresh}
        open={pastOpen} onOpenChange={setPastOpen} busy={chat.isLoading} onResume={resume}
        onNew={newConversation} onDeleted={id => { if (id === currentSessionId) newConversation(); }} />}
    </div>
  );
}
