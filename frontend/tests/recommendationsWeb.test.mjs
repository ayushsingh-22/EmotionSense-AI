import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loader } from './helpers/loadModule.mjs';

const el = tag => ({ children, asChild, variant, ...props }) => React.createElement(tag, props, children);
const frameworkMocks = (extra = {}) => ({
  'next/link': ({ children, href, ...props }) => React.createElement('a', { href, ...props }, children),
  'next/navigation': { useRouter: () => ({ push() {} }) },
  '@/lib/api': { api: { request: async () => ({ data: {} }) }, getBackendAuthToken: async () => 'token' },
  '@/components/ui/button': { Button: el('button') },
  '@/components/ui/alert-dialog': Object.fromEntries(['AlertDialog', 'AlertDialogAction', 'AlertDialogCancel', 'AlertDialogContent', 'AlertDialogDescription', 'AlertDialogFooter', 'AlertDialogHeader', 'AlertDialogTitle', 'AlertDialogTrigger'].map(n => [n, el('div')])),
  ...extra
});
const html = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));

const SUPPORT = { title: "You don't have to go through this alone.", body: ['Call Tele-MANAS on 14416.', 'It can also help to reach out to someone you trust and let them know how you are feeling.'],
  contacts: [{ label: 'Tele-MANAS', tel: '14416' }, { label: 'Tele-MANAS (alternate)', tel: '1-800-891-4416' }, { label: 'Emergency', tel: '112' }] };
const item = (position, over = {}) => ({ position, contentItemId: `c${position}`, title: `Activity ${position}`, type: 'breathing', durationSeconds: 304, imageUrl: `https://site.invalid/media/images/a${position}.webp`, hasAudio: true, reasonCodes: ['feeling_match'], reason: 'Because you said you feel anxious', ...over });
const runOf = over => ({ runId: '00000000-0000-4000-8000-000000000001', rulesVersion: 'rules-v1', personalized: false, support: null, items: [item(1), item(2), item(3)], emptyReason: null, ...over });

// ---------- Right now card logic ----------
test('right-now state: "hard to cope" works without a feeling; otherwise a feeling is required; only chosen keys are sent', () => {
  const m = loader()('lib/rightNow.ts');
  assert.equal(m.FEELINGS.length, 10);
  assert.deepEqual([...m.FEELINGS].map(f => f.value).sort(), ['angry', 'anxious', 'calm', 'happy', 'hopeful', 'neutral', 'overwhelmed', 'sad', 'stressed', 'tired']);
  assert.equal(m.canSubmit(m.initialRightNow), false);
  assert.equal(m.canSubmit({ ...m.initialRightNow, distress: true }), true, 'distress alone is enough');
  assert.equal(m.canSubmit({ ...m.initialRightNow, feeling: 'calm' }), true);
  assert.equal(JSON.stringify(m.buildRequest({ ...m.initialRightNow, distress: true }, 'Asia/Kolkata')), JSON.stringify({ distress: true, timezone: 'Asia/Kolkata' }));
  assert.equal(JSON.stringify(m.buildRequest({ feeling: 'anxious', distress: false, energy: 'low', minutes: 10 })), JSON.stringify({ feeling: 'anxious', energy: 'low', minutes: 10 }));
  assert.equal(m.toggle('low', 'low'), null); assert.equal(m.toggle(null, 'low'), 'low'); assert.equal(m.toggle('low', 'high'), 'high');
  assert.equal(m.durationLabel(304), '5 min'); assert.equal(m.durationLabel(15), '15 sec');
});

test('right-now card renders 10 feeling chips + hard-to-cope as toggle buttons in labelled groups; submit disabled until valid', () => {
  const { RightNowCard } = loader(frameworkMocks())('components/recommendations/RightNowCard.tsx');
  const out = html(RightNowCard);
  assert.equal((out.match(/data-chip="feeling"/g) || []).length, 10);
  assert.match(out, /<button(?=[^>]*aria-pressed="false")(?=[^>]*data-chip="distress")[^>]*>[\s\S]*?I(&#x27;|')m finding it hard to cope</);
  for (const legend of ['feeling-legend', 'energy-legend', 'time-legend']) assert.match(out, new RegExp(`role="group" aria-labelledby="${legend}"`));
  assert.equal((out.match(/<button(?=[^>]*type="button")[^>]*data-chip="/g) || []).length, 17, '10 feelings + distress + 3 energy + 3 time chips are real buttons');
  assert.match(out, /disabled=""[^>]*>Just save my check-in</);
  assert.match(out, /disabled=""[^>]*>Show suggestions</);
  assert.match(out, /How are you feeling right now\?/); assert.match(out, /min-h-11/, 'touch targets ≥ 44px');
});

// ---------- API client ----------
test('client: paths, methods, and 503 retry only for the GET', async () => {
  const calls = [];
  const m = loader({ './wellbeing': { request: async (config, retrySafe) => { calls.push([config.method || 'GET', config.url, retrySafe === true, config.data, config.params]); return { data: {} }; } } })('lib/recommendations.ts');
  await m.recommendations.create({ distress: true }); await m.recommendations.recent(1); await m.recommendations.select('run-1', 2); await m.recommendations.clear();
  assert.deepEqual(calls.map(c => c.slice(0, 3)), [['POST', '/api/me/recommendations', false], ['GET', '/api/me/recommendations', true], ['POST', '/api/me/recommendations/run-1/selection', false], ['DELETE', '/api/me/recommendations', false]]);
  assert.equal(JSON.stringify(calls[2][3]), '{"position":2}');
  assert.equal(JSON.stringify(calls[1][4]), '{"limit":"1"}');
});

test('client: every failure has a specific visible message (offline, 429, 503, 409/404 expired, 401, 400)', () => {
  const m = loader({ './wellbeing': { request: async () => ({}) } })('lib/recommendations.ts');
  const e = status => (status === undefined ? new Error('network') : { response: { status } });
  assert.match(m.suggestionErrorMessage(e(), 'create'), /Not sent yet/);
  assert.match(m.suggestionErrorMessage(e(), 'load'), /offline/);
  assert.match(m.suggestionErrorMessage(e(429), 'create'), /a lot just now/);
  assert.match(m.suggestionErrorMessage(e(503), 'load'), /waking up/);
  assert.match(m.suggestionErrorMessage(e(409), 'select'), /expired\. Get new suggestions/);
  assert.match(m.suggestionErrorMessage(e(404), 'select'), /no longer available\. Get new suggestions/);
  assert.match(m.suggestionErrorMessage(e(401), 'select'), /log in/);
  assert.match(m.suggestionErrorMessage(e(400), 'create'), /wasn't accepted/);
  assert.match(m.suggestionErrorMessage(e(500), 'clear'), /Something went wrong/);
});

test('client: suggestions hand-off uses sessionStorage (never the URL) and expires after 30 minutes', () => {
  const m = loader({ './wellbeing': { request: async () => ({}) } })('lib/recommendations.ts');
  const store = new Map(); const storage = { setItem: (k, v) => store.set(k, v), getItem: k => store.get(k) ?? null, removeItem: k => store.delete(k) };
  m.storeSuggestions(runOf(), storage);
  assert.equal(m.readSuggestions(storage).runId, runOf().runId);
  assert.match(m.SUGGESTIONS_KEY, /-v\d+$/);
  assert.equal(store.size, 1);
  assert.doesNotMatch(store.get(m.SUGGESTIONS_KEY), /anxious/);
  const now = JSON.parse(store.get(m.SUGGESTIONS_KEY)).savedAt;
  assert.ok(m.readSuggestions(storage, now + 1799999));
  assert.equal(m.readSuggestions(storage, now + 1800000), null);
  assert.equal(store.size, 0);
  assert.equal(m.readSuggestions({ getItem: () => '{bad json' }), null);
  const card = fs.readFileSync(new URL('../components/recommendations/RightNowCard.tsx', import.meta.url), 'utf8');
  assert.match(card, /router\.push\((['"])\/suggestions\1\)/); assert.doesNotMatch(card, /\/suggestions\?/);
});

// ---------- Start flow ----------
test('start flow: audio resolved before the session; each failure stage gives its own message; play() rejection handled', async () => {
  const m = loader()('lib/activityStart.ts');
  let sessionCalls = 0; const session = async () => { sessionCalls++; return 's1'; };
  assert.equal(JSON.stringify(await m.startActivity({ hasAudio: true, resolve: async () => 'https://x/a.mp3', startSession: session })), JSON.stringify({ url: 'https://x/a.mp3', sessionId: 's1' })); // VM realm: compare as JSON
  const fails = async args => { try { await m.startActivity(args); return null; } catch (e) { return e; } };
  const unavailable = await fails({ hasAudio: false, resolve: async () => 'u', startSession: session });
  assert.equal(unavailable.stage, 'unavailable'); assert.equal(unavailable.message, m.UNAVAILABLE_MESSAGE);
  sessionCalls = 0;
  const playback = await fails({ hasAudio: true, resolve: async () => { throw { response: { status: 503 } }; }, startSession: session });
  assert.equal(playback.stage, 'playback'); assert.match(playback.message, /waking up/); assert.equal(sessionCalls, 0, 'no orphan session when audio cannot be resolved');
  const offline = await fails({ hasAudio: true, resolve: async () => { throw new Error('net'); }, startSession: session });
  assert.match(offline.message, /couldn't reach/);
  const expired = await fails({ hasAudio: true, resolve: async () => 'u', startSession: async () => { throw { response: { status: 409 } }; }, sessionError: () => 'This suggestion has expired. Get new suggestions to continue.' });
  assert.equal(expired.stage, 'session'); assert.equal(expired.message, 'This suggestion has expired. Get new suggestions to continue.');
  const generic = await fails({ hasAudio: true, resolve: async () => 'u', startSession: async () => { throw { response: { status: 500 } }; } });
  assert.match(generic.message, /couldn't start/);
  assert.equal(await m.playAudio({ play: async () => {} }), 'playing');
  assert.equal(await m.playAudio({ play: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); } }), 'blocked');
  assert.equal(await m.playAudio({ play: async () => { throw Object.assign(new Error('x'), { name: 'NotSupportedError' }); } }), 'failed');
  assert.equal(await m.playAudio(null), 'failed');
});

test('shared player: Start button, loop default on for sleep, explicit "unavailable" instead of a silent disabled button', () => {
  const { ActivityPlayer } = loader(frameworkMocks())('components/ActivityPlayer.tsx');
  const sleep = html(ActivityPlayer, { content: { id: 'p', title: 'Pink', type: 'sleep', durationSeconds: 600, hasAudio: true }, startSession: async () => 's' });
  assert.match(sleep, /type="checkbox"[^>]* checked=""/); assert.match(sleep, />Start activity</);
  const breathing = html(ActivityPlayer, { content: { id: 'b', title: 'Box', type: 'breathing', durationSeconds: 304, hasAudio: true }, startSession: async () => 's', startLabel: 'Start' });
  assert.doesNotMatch(breathing, /checked=""/); assert.match(breathing, />Start</);
  const none = html(ActivityPlayer, { content: { id: 'n', title: 'None', type: 'sleep', durationSeconds: 600, hasAudio: false }, startSession: async () => 's' });
  assert.match(none, /Audio isn(&#x27;|')t available for this activity right now/); assert.doesNotMatch(none, /<button/);
  const src = fs.readFileSync(new URL('../components/ActivityPlayer.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /autoPlay/, 'play() is called explicitly so its rejection is handled');
  for (const needle of ['playAudio(audio.current)', "role=\"alert\"", 'onError={() => setError(MEDIA_ERROR_MESSAGE)}', "phase === 'starting' ? 'Starting…'"]) assert.ok(src.includes(needle), needle);
  const library = fs.readFileSync(new URL('../app/library/page.tsx', import.meta.url), 'utf8');
  assert.match(library, /<ActivityPlayer key=\{selected\.id\}/, 'Library uses the shared player');
});

// ---------- Suggestions screen ----------
const view = () => loader(frameworkMocks())('components/recommendations/SuggestionsView.tsx').SuggestionsView;

test('support block comes FIRST, takes focus, is announced, has tel links, and never links to chat', () => {
  const out = html(view(), { run: runOf({ support: SUPPORT, items: [item(1)] }) });
  const s = out.indexOf('data-section="support"'), c = out.indexOf('data-section="suggestions"'), card = out.indexOf('data-section="suggestion"');
  assert.ok(s >= 0 && s < c && c < card, 'support above the suggestions and cards');
  assert.match(out, /<h2 id="support-heading" tabindex="-1"/i);
  assert.match(out, /aria-live="assertive"/);
  for (const href of ['tel:14416', 'tel:18008914416', 'tel:112']) assert.ok(out.includes(`href="${href}"`), href);
  const support = out.slice(s, c);
  assert.doesNotMatch(support, /\/talk|chat/i, 'no chat link or mention inside the support block');
  assert.doesNotMatch(support, /aria-expanded|<details|collapse/i, 'never collapsible');
  // The internal review marker must never reach users (text, attributes or data-*).
  for (const rendered of [out, html(view(), { run: runOf({ support: SUPPORT, items: [] }) })]) {
    assert.doesNotMatch(rendered, /PENDING_SAFETY_REVIEW|PENDING SAFETY REVIEW|review-status|reviewStatus/i);
  }
  const src = fs.readFileSync(new URL('../components/recommendations/SupportBlock.tsx', import.meta.url), 'utf8');
  assert.match(src, /heading\.current\?\.focus\(\)/);
});

test('distress without feeling: support + grounding cards render; no support block when not returned', () => {
  const out = html(view(), { run: runOf({ support: SUPPORT, items: [item(1, { reason: 'A short, steady breathing guide' })] }) });
  assert.match(out, /Gentle things you could try/); assert.match(out, /A short, steady breathing guide/);
  assert.doesNotMatch(out, /<img/, 'distress cards leave the support view free of artwork');
  const calm = html(view(), { run: runOf() });
  assert.doesNotMatch(calm, /data-section="support"|Suggestions for right now/);
});

test('cards: up to 3 with artwork, title, duration, reason and Start; personalisation note links to You only when not personalised', () => {
  const out = html(view(), { run: runOf({ items: [item(1), item(2), item(3), item(4)] }) });
  assert.equal((out.match(/data-section="suggestion"/g) || []).length, 3);
  for (const part of ['src="https://site.invalid/media/images/a1.webp"', 'Activity 1', '5 min', 'Because you said you feel anxious', '>Start<']) assert.ok(out.includes(part), part);
  assert.match(out, /data-section="personalisation-note"[\s\S]*href="\/you"/);
  assert.doesNotMatch(html(view(), { run: runOf({ personalized: true }) }), /personalisation-note/);
});

test('empty state: links to Library and Chat (the only place Chat appears)', () => {
  const out = html(view(), { run: runOf({ items: [], emptyReason: 'NO_MATCHING_ACTIVITY' }) });
  assert.match(out, /data-section="empty"/); assert.match(out, /href="\/library"/); assert.match(out, /href="\/talk"/);
  const withSupport = html(view(), { run: runOf({ items: [], emptyReason: 'NO_MATCHING_ACTIVITY', support: SUPPORT }) });
  assert.ok(withSupport.indexOf('href="/talk"') > withSupport.indexOf('data-section="suggestions"'), 'chat link only in the empty state, below support');
});

// ---------- Settings ----------
test('settings: clear suggestion history with confirmation, and the consent text covers history', () => {
  const { ClearSuggestionHistory, CLEAR_EXPLANATION } = loader(frameworkMocks())('components/recommendations/ClearSuggestionHistory.tsx');
  const out = html(ClearSuggestionHistory);
  assert.match(out, />Clear suggestion history</); assert.match(out, /Clear suggestion history\?/); assert.match(out, />Cancel</); assert.match(out, />Clear history</);
  assert.match(CLEAR_EXPLANATION, /activity history and feedback are kept/);
  const settings = fs.readFileSync(new URL('../app/settings/page.tsx', import.meta.url), 'utf8');
  assert.match(settings, /<ClearSuggestionHistory \/>/);
  const consent = fs.readFileSync(new URL('../components/WellbeingSettings.tsx', import.meta.url), 'utf8');
  assert.match(consent, /mood check-ins, the activities you do and the feedback you give/);
  const home = fs.readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
  assert.match(home, /<RightNowCard \/>/);
});

import * as safety from '../../contracts/recommendationSafety.mjs';
for (const [label, input, expected] of [
  ['flag', { distress: true }, true],
  ['feeling', { feeling: 'overwhelmed' }, true],
  ['both', { distress: true, feeling: 'overwhelmed' }, true],
  ['neither', { feeling: 'calm' }, false]
]) test('combined recommendation safety: ' + label, async () => {
  let stored = '{}';
  const { demoAdapter } = loader({
    './demoSession': { inDemo: () => true, demoKey: 'fixture', demoUser: { id: 'fixture' } },
    '../../contracts/recommendationSafety.mjs': safety,
    '../../content/catalog.json': JSON.parse(fs.readFileSync('../content/catalog.json','utf8'))
  }, { crypto, location: { origin: 'http://localhost' }, sessionStorage: {
    getItem: () => stored, setItem: (_, value) => { stored = value; }
  } })('lib/demoApi.ts');
  const data = (await demoAdapter({ method: 'post', url: '/api/me/recommendations', data: input })).data.data;
  assert.equal(Boolean(data.support), expected);
  assert.ok(data.items.length > 0);
  assert.ok(Object.keys(data).indexOf('support') < Object.keys(data).indexOf('items'));
  for (const item of data.items) {
    assert.ok(item.durationSeconds >= 60 && item.reason);
    assert.equal(item.reasonCodes.includes('grounding'), expected);
    if (expected) {
      assert.ok(['breathing','meditation'].includes(item.type));
      assert.match(item.reason, /^A short, (steady breathing guide|quiet pause)/);
    }
  }
  if (expected) {
    const flag = (await demoAdapter({ method: 'post', url: '/api/me/recommendations', data: { distress: true } })).data.data;
    assert.deepEqual(data.items.map(i => i.contentItemId), flag.items.map(i => i.contentItemId));
  }
  const client = loader({ './wellbeing': {} })('lib/recommendations.ts');
  let handoff;
  const storage = { setItem: (_, v) => { handoff = v; }, getItem: () => handoff };
  client.storeSuggestions(data, storage);
  const saved = JSON.parse(handoff);
  assert.deepEqual(Object.keys(saved).sort(), ['items','runId','savedAt','support']);
  assert.deepEqual(saved.support, JSON.parse(JSON.stringify(data.support)));
  for (const card of saved.items) assert.deepEqual(Object.keys(card).sort(), ['contentItemId','durationSeconds','reason','title','type']);
  assert.doesNotMatch(handoff, /"(?:feeling|energy|minutes|distress|freeText|reasonCodes|imageUrl)"|overwhelmed/i);
  const reload = loader({ './wellbeing': {} })('lib/recommendations.ts').readSuggestions(storage);
  assert.equal(Boolean(reload.support), expected);
  assert.equal(reload.items.length, data.items.length);
  const out = html(view(), { run: client.readSuggestions(storage) });
  const support = out.indexOf('data-section="support"');
  assert.equal(support >= 0, expected);
  if (expected) assert.ok(support < out.indexOf('data-section="suggestion"'));
  for (const row of JSON.parse(stored).runs) {
    assert.deepEqual(Object.keys(row).sort(), ['createdAt','id','items','selectedPosition']);
    for (const link of row.items) assert.deepEqual(Object.keys(link).sort(), ['contentItemId','position']);
  }
  assert.doesNotMatch(stored, /distress|overwhelmed|grounding|14416/);
  const catalog = (await demoAdapter({ method: 'get', url: '/api/content' })).data.data;
  assert.equal(catalog.find(i => i.title === 'Gentle Chime').durationSeconds, 15);
});

test('failed tab writes never replace support with an older ordinary result', () => {
  const m = loader({ './wellbeing': {} })('lib/recommendations.ts');
  const storage = { setItem() { throw new Error('disabled'); }, getItem: () => JSON.stringify({ run: runOf(), savedAt: Date.now() }) };
  const run = runOf({ runId: 'new', support: SUPPORT });
  m.storeSuggestions(run, storage);
  assert.equal(m.readSuggestions(storage)?.runId, 'new');
  assert.equal(m.readSuggestions(storage, Date.now() + 25 * 3600000), null);
});

test('only presentation survives reload, new requests clear it before sending, and sign-out invalidates pending responses', async () => {
  const tab = new Map();
  const sessionStorage = { setItem: (k,v) => tab.set(k,v), getItem: k => tab.get(k), removeItem: k => tab.delete(k) };
  let resolve;
  const load = loader({ './wellbeing': { request: () => {
    assert.equal(tab.size, 0);
    return new Promise(done => { resolve = done; });
  } } }, { sessionStorage, localStorage: new Proxy({}, { get() { assert.fail('unexpected persistent access'); } }) });
  const m = load('lib/recommendations.ts');
  const cache = load('lib/suggestionCache.ts');
  const extra = { feeling: 'overwhelmed', distress: true, energy: 'low', minutes: 5, freeText: 'private text' };
  m.storeSuggestions(runOf({ ...extra, support: { ...SUPPORT, ...extra, contacts: SUPPORT.contacts.map(c => ({ ...c, ...extra })) },
    items: [item(1, { ...extra, reasonCodes: ['fits_time'], reason: 'Fits in the 5 minutes you have' })] }));
  assert.equal(tab.size, 1);
  assert.doesNotMatch(tab.get(m.SUGGESTIONS_KEY), /"feeling"|"energy"|minutes|distress|overwhelmed|private text|freeText/i);
  const pending = m.recommendations.create({ distress: true });
  cache.clearSuggestions();
  resolve({ data: runOf() });
  await assert.rejects(pending);
  assert.equal(m.readSuggestions(), null);
});

test('missing Firebase session and API 401s erase the presentation, including a repeated 401', async () => {
  let rejection;
  let saved;
  const sessionStorage = { setItem: (_,v) => { saved = v; }, getItem: () => saved, removeItem: () => { saved = null; } };
  const load = loader({
    './firebaseClient': { currentIdToken: async () => null },
    axios: { create: () => ({ interceptors: { request: { use() {} }, response: { use(_, fn) { rejection = fn; } } } }) },
    './performance': { PerformanceMonitor: { end() {} } }, './voiceConsent': {}, '@/lib/demoSession': { inDemo: () => false }
  }, { sessionStorage, navigator: { locks: { request: (_, fn) => fn() } }, fetch: async () => ({ status: 401 }), Event,
    window: { dispatchEvent() {} } });
  const cache = load('lib/suggestionCache.ts');
  const api = load('lib/api.ts');
  for (const fail of [() => api.getBackendAuthToken(), () => rejection({ response: { status: 401 }, config: { _retried: true } })]) {
    cache.storeSuggestions(runOf());
    assert.ok(saved);
    await assert.rejects(fail());
    assert.equal(saved, null);
  }
});

test('reload resolves personalization in memory and raw same-origin 401 clears the result', async () => {
  const tab = new Map();
  const sessionStorage = { setItem: (k,v) => tab.set(k,v), getItem: k => tab.get(k), removeItem: k => tab.delete(k) };
  const window = { location: { origin: 'https://example.invalid' }, fetch: async () => ({ status: 401 }) };
  loader({}, { sessionStorage })('lib/suggestionCache.ts').storeSuggestions(runOf({ personalized: true }));
  const cache = loader({}, { sessionStorage, window })('lib/suggestionCache.ts');
  const cleanup = cache.observeUnauthorized();
  await cache.restorePresentation(async () => [{ id: runOf().runId, personalized: true }]);
  assert.equal(cache.readSuggestions().personalized, true);
  assert.doesNotMatch(tab.get(cache.SUGGESTIONS_KEY), /personalized/);
  await window.fetch('/api/auth/me');
  assert.equal(tab.size, 0);
  cleanup();
});
