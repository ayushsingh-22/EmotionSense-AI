import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loader } from './helpers/loadModule.mjs';

test('only opted-in GET requests can retry after 503', async () => {
  const calls = [];
  const { request } = loader({
    './api': { api: { request: async () => ({ data: null }) } },
    './wellbeingRetry': { retryOnce: (fn, safe) => { calls.push(safe); return fn(); } }
  })('lib/wellbeing.ts');
  for (const method of [undefined, 'get', 'PUT', 'PATCH', 'POST', 'DELETE']) await request({ method }, true);
  await request({ method: 'GET' }, false);
  assert.deepEqual(calls, [true, true, false, false, false, false, false]);
});

test('insights responses and caught authentication errors stay out of console output', async () => {
  let logged = 0;
  const bump = () => { logged++; };
  const client = loader({ './api': { api: { get: async () => ({ data: { data: {} } }) } } },
    { console: { log: bump, error: bump, warn: bump }, URLSearchParams })('lib/insightsApi.ts');
  await client.getUserStats('phase2a-test');
  assert.equal(logged, 0);
  for (const path of ['lib/insightsApi.ts','contexts/AuthContext.tsx']) {
    assert.doesNotMatch(fs.readFileSync(path, 'utf8'), /console\.\w+\(.*\berror\s*\)/);
  }
});

test('API interceptor rejects failed authentication before transport', async () => {
  const handlers = [];
  const api = { interceptors: { request: { use(fn) { handlers.push(fn); } }, response: { use() {} } } };
  loader({ axios: { create: () => api }, './performance': {}, './voiceConsent': {}, '@/lib/demoSession': { inDemo: () => false } },
    { navigator: { locks: { request: (_, fn) => fn() } }, fetch: async () => ({ status: 503, ok: false }) })('lib/api.ts');
  let attached = false;
  await assert.rejects(handlers[0]({ headers: { set() { attached = true; } } }));
  assert.equal(attached, false);
});

test('a newly received expired credential fails before authorization is attached', async () => {
  const handlers = [];
  const api = { interceptors: { request: { use(fn) { handlers.push(fn); } }, response: { use() {} } } };
  const expired = Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url');
  loader({ axios: { create: () => api }, './performance': {}, './voiceConsent': {}, '@/lib/demoSession': { inDemo: () => false } },
    { atob, navigator: { locks: { request: (_, fn) => fn() } },
      fetch: async () => ({ status: 200, ok: true, json: async () => ({ token: ['fixture', expired, 'fixture'].join('.') }) }) })('lib/api.ts');
  let attached = false;
  await assert.rejects(handlers[0]({ headers: { set() { attached = true; } } }));
  assert.equal(attached, false);
});
