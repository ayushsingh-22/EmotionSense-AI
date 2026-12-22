import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loader } from './helpers/loadModule.mjs';

test('registration and profile bootstrap have separate credential boundaries', () => {
  const source = fs.readFileSync('contexts/AuthContext.tsx', 'utf8');
  assert.match(source, /createUserWithEmailAndPassword\(browserAuth\(\), email.trim\(\), password\)/);
  assert.match(source, /api.post\('\/api\/auth\/bootstrap', \{ name: pending.name, isAdult: pending.isAdult \}\)/);
  assert.doesNotMatch(source, /sessionStorage.setItem|next-auth|api\/auth\/register|api\/access-token/);
  for (const path of ['app/api/auth/register/route.ts','app/api/auth/[...nextauth]/route.ts','app/api/access-token/route.ts']) {
    assert.equal(fs.existsSync(path), false);
  }
});

function transport() {
  let send, reject, reads = 0, retries = 0;
  const api = { request: () => ++retries, interceptors: {
    request: { use(fn) { send ??= fn; } }, response: { use(_, fn) { reject = fn; } }
  } };
  loader({
    axios: { create: () => api }, './performance': { PerformanceMonitor: { end() {} } },
    './firebaseClient': { currentIdToken: async () => String(++reads) },
    './voiceConsent': {}, '@/lib/demoSession': { inDemo: () => false },
  }, { setTimeout: fn => fn() })('lib/api.ts');
  return { send, reject, reads: () => reads, retries: () => retries };
}

test('each authorized call requests a current token and rejects an alternate destination', async () => {
  const { send, reads } = transport();
  const config = { url: '/api/profile', baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080', headers: { set() {} } };
  await send(config);
  await send(config);
  await assert.rejects(send({ ...config, baseURL: 'https://other.invalid' }));
  await assert.rejects(send({ ...config, url: '//other.invalid/api/profile' }));
  assert.equal(reads(), 2);
});

test('one 503 retry for reads and none for mutations or reads with an existing retry owner', async () => {
  const { reject, retries } = transport();
  const failure = { response: { status: 503 }, config: { method: 'get' } };
  await reject(failure);
  await assert.rejects(reject(failure));
  for (const method of ['post', 'delete', 'put', 'patch']) await assert.rejects(reject({ ...failure, config: { method } }));
  await assert.rejects(reject({ ...failure, config: { method: 'get', managedRetry: true } }));
  assert.equal(retries(), 1);
});

test('auth failures stay generic and transport errors never claim invalid credentials', () => {
  const { authMessage } = loader({ 'firebase/app': {}, 'firebase/auth': {} })('lib/firebaseClient.ts');
  for (const code of ['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password']) {
    assert.equal(authMessage({ code }), 'Invalid email or password.');
  }
  for (const code of ['auth/network-request-failed', 'auth/internal-error', 'auth/timeout']) {
    assert.match(authMessage({ code }), /Service unavailable/);
  }
});
