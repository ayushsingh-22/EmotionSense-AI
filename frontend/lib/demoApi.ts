import { assessTalk } from '../../contracts/talkSafety.mjs';
import starter from '../../content/catalog.json';
import { supportFor, eligibleActivity, groundingReason } from '../../contracts/recommendationSafety.mjs';
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import type { ChatMessageResult } from "@/types";
import type { Activity, Content, Journal, Mood } from "./wellbeing";
import { demoKey, demoUser, inDemo } from "./demoSession";

const catalogue = [
  ["db31005e-4e35-5f2d-a72d-bb2d4f9c8f4f", "Soft Rain", "soft-rain", "sleep", ["sleep", "relax"]],
  ["b353aa11-ee31-5ad8-8a4a-a8d65f0f7d76", "4-7-8 Breathing", "breathing-4-7-8", "breathing", ["anxiety", "relax"]],
  ["c2337ac3-ebb8-51c8-91ad-2a5cbadb51d1", "Box Breathing", "box-breathing", "breathing", ["stress", "focus"]],
  ["chime", "Gentle Chime", "gentle-chime", "meditation", ["mindfulness", "relax"]],
  ["pink", "Pink Noise", "pink-noise", "audio", ["sleep", "stress"]],
  ["brown", "Brown Noise", "brown-noise", "audio", ["focus", "relax"]],
] as const;

const activities: (Content & { audio: string })[] = catalogue.map(([id, title, file, type, tags]) => ({
  id, title, type, durationSeconds: starter.items.find(item => item.audio.path === "/media/audio/" + file + "-v1.mp3")!.durationSeconds, needTags: [...tags], language: "en", hasAudio: true,
  description: type === "breathing" ? "Follow the tones at your own pace." : "Listen at a comfortable volume.",
  imageUrl: "/media/images/" + file + "-v1.webp", audio: "/media/audio/" + file + "-v1.mp3",
}));

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
type Conversation = { id: string; session_title: string; created_at: string; updated_at: string; preview: string };
type Message = { id: string; session_id: string; content: string; role: string; created_at: string };
type Run = { id: string; createdAt: string; selectedPosition: number | null; items: { contentItemId: string; position: number }[] };

function seed() {
  const createdAt = now();
  return {
    profile: { id: demoUser.id, email: demoUser.email, full_name: demoUser.name, created_at: createdAt },
    contact: { contact_name: "Sam", contact_email: "sam@example.test", contact_phone: "", notify_enabled: false },
    preferences: { language: "en", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      activityTypes: [] as string[], supportModes: [], accessibility: { largeText: false, reduceMotion: false } },
    consents: ["voice_processing", "personalized_recommendations"].map(purpose => ({ purpose, granted: false })),
    moods: [{ id: uid(), moodLabel: "calm", moodScore: 7, energyScore: 6, note: "A quiet morning walk.", createdAt }] as Mood[],
    journals: [{ id: uid(), title: "A small pause", body: "I took a few minutes to sit outside before starting work.", createdAt, updatedAt: createdAt }] as Journal[],
    chats: [] as Conversation[], messages: [] as Message[], runs: [] as Run[],
    sessions: [] as (Activity & { feedback?: unknown })[],
    summaries: Array.from({ length: 7 }, (_, index) => {
      const time = new Date(Date.now() - index * 86400000).toISOString();
      const date = time.slice(0, 10);
      const emotion = index % 2 ? "neutral" : "joy";
      const content = "Sample reflection · " + (index % 2 ? "A busy day with a quiet evening." : "Time outside was a welcome break.");
      return { id: uid(), date, created_at: time, updated_at: time, content, emotion,
        emotion_emoji: index % 2 ? "😐" : "😊", emotion_summary: {
          dominant_emotion: emotion, mood_score: [78, 62, 84, 58, 72, 65, 74][index],
          emotion_counts: { [emotion]: 3 }, message_count: 3, context_summary: content,
          time_segments: ["morning", "afternoon", "evening"].map(period => ({ period, emotion, count: 1 })),
        } };
    }),
  };
}

type State = ReturnType<typeof seed>;

function historyLinks({ id, createdAt, selectedPosition, items }: Run): Run {
  return { id, createdAt, selectedPosition, items: items.map(({ contentItemId, position }) => ({ contentItemId, position })) };
}

function read(): State {
  const raw = inDemo() && sessionStorage.getItem(demoKey);
  if (!raw) throw new Error("Demo ended");
  if (raw !== "{}") {
    const state: State = JSON.parse(raw);
    if (state.runs.some(row => 'support' in row)) {
      state.runs = state.runs.map(historyLinks);
      save(state);
    }
    return state;
  }
  const state = seed();
  save(state);
  return state;
}

function save(state: State) {
  if (inDemo() && sessionStorage.getItem(demoKey)) sessionStorage.setItem(demoKey, JSON.stringify(state));
}

export function demoExport() {
  return new Blob([JSON.stringify(read(), null, 2)], { type: "application/json" });
}

function weekly(state: State) {
  const days = state.summaries.map(row => ({ date: row.date, emotion: row.emotion,
    mood_score: row.emotion_summary.mood_score, activity_count: 3, has_data: true })).reverse();
  return { id: "demo-week", week_start: days[0].date, week_end: days[6].date, daily_arc: days,
    dominant_emotion: "joy", emotion_emoji: "😊", avg_mood_score: 70, emotion_summary: { joy: 12, neutral: 9 },
    total_messages: 21, total_activities: 21, active_days: 7, mood_variance: 8, peak_mood_day: days[4],
    low_mood_day: days[3], key_highlights: [], reflection_text: "Sample week · A few peaceful moments stood out." };
}

function start(state: State, contentItemId: string) {
  const session = { id: uid(), contentItemId, status: "started" };
  state.sessions.push(session);
  return session;
}

function handle(state: State, config: InternalAxiosRequestConfig) {
  const path = new URL(config.url!, location.origin).pathname;
  const method = config.method;
  const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data || {};
  const params = config.params || {};
  const parts = path.split("/");
  const id = parts[4];
  const ok = (data: unknown) => ({ success: true, data, nextCursor: null });

  switch (path) {
    case "/api/profile":
      if (method === "patch") Object.assign(state.profile, body);
      return state.profile;
    case "/api/me/preferences":
      if (method === "put") state.preferences = body;
      return ok(state.preferences);
    case "/api/me/consents": {
      if (method === "get") return ok(state.consents);
      const consent = state.consents.find(c => c.purpose === body.purpose)!;
      consent.granted = body.granted;
      return ok(consent);
    }
    case "/api/content":
      return ok(activities.filter(item => (!params.type || item.type === params.type) &&
        (!params.need || item.needTags.includes(params.need)) &&
        (!params.maxDurationSeconds || Number(item.durationSeconds) <= Number(params.maxDurationSeconds))));
    case "/api/me/activity-sessions":
      return ok(start(state, body.contentItemId));
    case "/api/me/recommendations": {
      if (method === "delete") { state.runs = []; return ok(null); }
      if (method === "get") return ok(state.runs.slice(0, Number(params.limit || 10)).map(row => ({
        ...row, personalized: false, items: row.items.map(link => {
          const item = activities.find(activity => activity.id === link.contentItemId);
          return { ...link, title: item?.title, type: item?.type, durationSeconds: item?.durationSeconds };
        })
      })));
      const runId = uid();
      const support = supportFor(body);
      const needs: Record<string, string> = {
        anxious: "anxiety", stressed: "stress", tired: "sleep",
        happy: "mindfulness", hopeful: "focus", neutral: "focus", calm: "relax",
      };
      const need = support ? "relax" : needs[body.feeling] || "relax";
      const rank = (item: Content) =>
        Number(item.needTags.includes(need)) * 3 +
        Number(state.preferences.activityTypes.includes(item.type)) * 2 +
        Number(body.energy === "low" && item.type !== "breathing");
      const items = activities
        .filter(item => eligibleActivity(item, Boolean(support)) && (!body.minutes || Number(item.durationSeconds) <= body.minutes * 60))
        .sort((a, b) => rank(b) - rank(a))
        .slice(0, 3).map((item, index) => ({ ...item, position: index + 1, contentItemId: item.id,
          reasonCodes: support ? ["grounding"] : [], reason: support ? groundingReason(item.type) : state.preferences.activityTypes.includes(item.type)
            ? "One of your preferred activity types." : item.description || item.title }));
      const run = { runId, id: runId, support, items, rulesVersion: "demo", personalized: false,
        emptyReason: null, selectedPosition: null, createdAt: now() };
      state.runs.unshift(historyLinks(run));
      return ok(run);
    }
    case "/api/chat/sessions": {
      if (method === "get") return ok({ sessions: state.chats.filter(c => c.preview) });
      const chat = { id: uid(), session_title: body.sessionTitle || "Conversation", created_at: now(), updated_at: now(), preview: "" };
      state.chats.unshift(chat);
      return ok(chat);
    }
    case "/api/messages/emotion-history": {
      const emotion = new URLSearchParams(params).get("emotion");
      return { messages: state.summaries.filter(row => !emotion || row.emotion === emotion)
        .map(row => ({ ...row, emotion_confidence: .8 })) };
    }
    case "/api/insights/daily": return ok({ insights: state.summaries });
    case "/api/insights/weekly": return ok({ insights: [weekly(state)] });
    case "/api/journal/list": return ok({ journals: state.summaries });
    case "/api/journal/refresh":
    case "/api/journal/generate": {
      const summary = state.summaries.find(row => row.date === body.date) || state.summaries[0];
      summary.content = "Sample reflection · " + state.messages.filter(m => m.role === "user").length + " messages and " + state.moods.length + " check-ins in this demo.";
      summary.updated_at = now();
      return ok(summary);
    }
    case "/api/health": return { status: "ok", timestamp: now() };
  }

  if (path.startsWith("/api/content/")) {
    const item = activities.find(row => row.id === parts[3])!;
    return ok(id === "playback" ? { url: item.audio } : item);
  }
  if (path.startsWith("/api/me/mood-checkins") || path.startsWith("/api/me/journals")) {
    const rows = parts[3] === "journals" ? state.journals : state.moods;
    const index = rows.findIndex(row => row.id === id);
    if (method === "delete") { if (index >= 0) rows.splice(index, 1); return ok(null); }
    if (method === "patch") return ok(Object.assign(rows[index], body, { updatedAt: now() }));
    if (method === "post") {
      const row = { ...body, id: uid(), createdAt: now(), updatedAt: now() };
      rows.unshift(row);
      return ok(row);
    }
    return ok(rows.filter(row => (!params.from || row.createdAt >= params.from) &&
      (!params.to || row.createdAt.slice(0, 10) <= params.to)));
  }
  if (path.startsWith("/api/me/activity-sessions/")) {
    const session = state.sessions.find(row => row.id === id)!;
    if (parts[5] === "feedback") session.feedback = body;
    else session.status = body.status;
    return ok(session);
  }
  if (path.startsWith("/api/me/recommendations/")) {
    const run = state.runs.find(row => row.id === id)!;
    run.selectedPosition = body.position;
    return ok({ session: start(state, run.items.find(item => item.position === body.position)!.contentItemId) });
  }
  if (path.startsWith("/api/chat/sessions/")) {
    if (method === "delete") {
      state.chats = state.chats.filter(row => row.id !== id);
      state.messages = state.messages.filter(row => row.session_id !== id);
      return ok(null);
    }
    if (parts[5] === "title") return ok(Object.assign(state.chats.find(row => row.id === id)!, { session_title: body.title }));
    return ok({ messages: state.messages.filter(row => row.session_id === id) });
  }
  if (path.startsWith("/api/journal/")) return ok(parts[3] === "today" ? state.summaries[0] : state.summaries.find(row => row.date === parts[3]) || null);
  if (path.startsWith("/api/emergency/check/")) return { success: true, hasEmergencyContact: !!state.contact.contact_email };
  if (path.startsWith("/api/emergency/")) {
    if (method === "delete") state.contact = { contact_name: "", contact_email: "", contact_phone: "", notify_enabled: false };
    if (body.contactName) Object.assign(state.contact, { contact_name: body.contactName, contact_email: body.contactEmail, contact_phone: body.contactPhone });
    if ("notifyEnabled" in body) state.contact.notify_enabled = body.notifyEnabled;
    return ok(state.contact.contact_email ? state.contact : null);
  }
  throw new Error("Unavailable in demo mode: " + path);
}

// Every request terminates here, including unknown endpoints. Never fall through to the backend.
export const demoAdapter: AxiosAdapter = async config => {
  const state = read();
  const data = handle(state, config);
  if (config.method !== "get") save(state);
  return { data, status: 200, statusText: "OK", headers: {}, config };
};

export async function demoReply(message: string, sessionId: string | undefined, callbacks: {
  onToken: (text: string) => void;
  onDone: (result: ChatMessageResult) => void;
}) {
  const state = read();
  const chat = state.chats.find(row => row.id === sessionId);
  if (!chat) throw new Error("Start a new demo conversation.");
  const replies = [
    "What part of today would you like to talk about first?",
    "What was going through your mind in that moment?",
    "Would you like to keep talking or pause for a quiet moment?",
  ];
  const reply = replies[(state.messages.filter(row => row.session_id === chat.id).length / 2) % replies.length];
  const makeMessage = (role: string, content: string) => ({ id: uid(), session_id: chat.id, content,
    message: content, role, timestamp: now(), created_at: now(), emotion: null, confidence: null, emotionConfidence: null });
  const userMessage = makeMessage("user", message);
  const { showSupport } = assessTalk(message, undefined);
  const aiResponse = { ...makeMessage("assistant", reply), metadata: { showSupport } };
  state.messages.push(userMessage, aiResponse);
  if (!chat.preview) chat.session_title = showSupport ? "Conversation " + chat.created_at.slice(0, 10) : message.slice(0, 40);
  chat.preview = reply;
  chat.updated_at = now();
  save(state);
  for (const token of reply.split(/(?<= )/)) {
    await new Promise(resolve => setTimeout(resolve, 45));
    callbacks.onToken(token);
  }
  callbacks.onDone({ userMessage, aiResponse, sessionId: chat.id, contextLength: 0, hasContext: false,
    emotion: { detected: "neutral", confidence: 0, scores: {} } });
}
