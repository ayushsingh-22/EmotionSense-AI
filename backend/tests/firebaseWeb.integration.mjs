import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { fork } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import db from '../src/lib/prisma.js';
import { assertSafeTestDatabase } from './devDbGuard.js';
import { firebaseOptions, DEMO } from '../src/auth/firebase.js';
import { buildApp } from '../src/server.js';

const requireWeb = createRequire(new URL('../../frontend/package.json', import.meta.url));
const { chromium } = requireWeb('@playwright/test');
const base = 'http://127.0.0.1:4387';
const emulator = 'http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST;
const address = 'firebase-test-' + randomUUID() + '@example.invalid';
const first = randomUUID(), second = randomUUID();

async function action(page, mode) {
  const response = await fetch(emulator + '/emulator/v1/projects/' + DEMO + '/oobCodes', { redirect: 'error' });
  const { oobCodes } = await response.json();
  const record = oobCodes.find(item => item.email === address && item.requestType === mode);
  assert.ok(record);
  const url = new URL('/auth/action', base);
  url.searchParams.set('mode', mode === 'VERIFY_EMAIL' ? 'verifyEmail' : 'resetPassword');
  url.searchParams.set('oobCode', record.oobCode);
  await page.goto(url.href);
  await page.waitForURL(base + '/auth/action');
}

async function login(page, password) {
  await page.goto(base + '/auth/login?returnTo=%2Fyou');
  await page.locator('#email').fill(address);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
}

test('website auth with guarded Neon and isolated Auth emulator', { timeout: 200000 }, async () => {
  assert.equal(firebaseOptions(process.env).projectId, DEMO);
  await assertSafeTestDatabase(db);
  process.env.CORS_ORIGIN = base;
  const api = buildApp().listen(0, '127.0.0.1');
  await once(api, 'listening');
  const backend = 'http://127.0.0.1:' + api.address().port;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(path|systemroot|temp|tmp|localappdata|userprofile|appdata|comspec|pathext|windir|homedrive|homepath)$/i.test(key)));
  const web = fork(new URL('../../frontend/tests/firebaseServer.mjs', import.meta.url), [], {
    cwd: new URL('../../frontend/', import.meta.url), silent: true, windowsHide: true,
    env: { ...env, NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_API_URL: backend,
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: DEMO, NEXT_PUBLIC_FIREBASE_API_KEY: 'demo',
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost', NEXT_PUBLIC_FIREBASE_APP_ID: 'demo',
      NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: emulator }
  });
  web.stdout.resume();
  web.stderr.resume();
  let browser;
  try {
    await Promise.race([once(web, 'message'), once(web, 'exit').then(() => { throw Error('Website startup failed'); })]);
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
    const page = await browser.newPage();
    const other = await browser.newPage();
    let legacy = false, leaked = false;
    for (const tab of [page, other]) {
      tab.setDefaultTimeout(25000);
      await tab.route('**/*', route => {
        const req = route.request(), url = new URL(req.url());
        if (![base, backend, emulator].includes(url.origin)) return route.abort();
        if (url.origin === base && url.pathname.startsWith('/api/')) legacy = true;
        if (url.origin === backend && (req.postData() || '').includes('password')) leaked = true;
        return route.continue();
      });
    }
    await page.goto(base + '/auth/signup');
    await page.locator('#fullName').fill('Web Fixture');
    await page.locator('#email').fill(address);
    await page.locator('#password').fill(first);
    await page.locator('input[type=checkbox]').check();
    await page.locator('button[type=submit]').click();
    await page.waitForURL('**/auth/verify-email');
    await page.getByRole('button', { name: /Request another link in/ }).waitFor();
    await login(page, first);
    await page.waitForURL('**/auth/verify-email**');
    assert.equal(await db.user.count({ where: { email: address } }), 0);
    await action(other, 'VERIFY_EMAIL');
    await other.getByText('Email verified', { exact: true }).waitFor();
    await login(other, first);
    await other.locator('#name').fill('Web Fixture');
    await other.locator('input[type=checkbox]').check();
    await other.locator('button[type=submit]').click();
    await other.waitForURL(base + '/you');
    const endpoint = backend + '/api/auth/me';
    let attempts = 0;
    await other.route(endpoint, route => {
      if (route.request().method() !== 'GET') return route.continue();
      if (++attempts === 1) return route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': base }, json: {} });
      return route.continue();
    });
    await other.reload();
    await other.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
    assert.equal(attempts, 2);
    await other.unroute(endpoint);
    await other.evaluate(() => sessionStorage.setItem('mindhaven-suggestions-v1', 'fixture'));
    const skip = other.getByRole('button', { name: 'Not now', exact: true });
    if (await skip.isVisible()) await skip.click();
    await other.getByRole('button', { name: 'Sign out', exact: true }).click();
    await other.getByRole('button', { name: 'Sign out', exact: true }).waitFor({ state: 'hidden' });
    assert.equal(await other.evaluate(() => sessionStorage.getItem('mindhaven-suggestions-v1')), null);
    await page.goto(base + '/auth/forgot-password');
    await page.locator('input[type=email]').fill(address);
    await page.locator('button[type=submit]').click();
    await page.waitForURL('**/auth/reset-password');
    await action(other, 'PASSWORD_RESET');
    await other.locator('input[type=password]').fill(second);
    await other.locator('button[type=submit]').click();
    await other.getByText('Password updated', { exact: true }).waitFor();
    await login(other, first);
    await other.getByText('Invalid email or password.', { exact: true }).waitFor();
    await login(other, second);
    await other.waitForURL(base + '/you');
    assert.equal(await db.user.count({ where: { email: address } }), 1);
    // Suppress only the optional emergency-contact nudge during account actions.
    await other.addLocatorHandler(other.getByRole('button', { name: 'Not now', exact: true }), async button => button.click());
    await other.goto(base + '/settings');
    await other.getByRole('button', { name: 'Download my data', exact: true }).click();
    const passwordField = other.getByLabel('Confirm your password', { exact: true });
    await passwordField.fill(second);
    const exported = other.waitForResponse(res => res.url() === backend + '/api/me/export' && res.request().method() === 'POST');
    await other.getByRole('button', { name: 'Download', exact: true }).click();
    const response = await exported;
    assert.equal(response.status(), 200);
    const document = await response.json();
    assert.ok(document.firebaseAccount?.createdAt && document.firebaseAccount.lastSignInAt && !document.loginSessions);
    const updated = randomUUID();
    await other.goto(base + '/auth/change-password');
    await other.locator('input[type=password]').first().fill(second);
    await other.locator('input[autocomplete=new-password]').fill(updated);
    await other.getByRole('button', { name: 'Change password', exact: true }).click();
    await other.waitForURL(base + '/auth/login');
    await login(other, updated);
    await other.waitForURL(base + '/you');
    await other.goto(base + '/auth/change-password');
    await other.getByRole('button', { name: 'Sign out on all devices' }).click();
    await other.waitForURL(base + '/auth/login');
    await login(other, updated);
    await other.waitForURL(base + '/you');
    await other.goto(base + '/profile');
    await other.getByRole('button', { name: 'Delete Account', exact: true }).click();
    await other.locator('#confirm-email').fill(address);
    await other.locator('#confirm-text').fill('delete my account');
    await other.locator('#confirm-password').fill(updated);
    const deleted = other.waitForResponse(res => res.url() === backend + '/api/auth/account' && res.request().method() === 'DELETE');
    await other.locator('[role=dialog], [role=alertdialog]').getByRole('button', { name: 'Delete Account', exact: true }).click();
    assert.equal((await deleted).status(), 200);
    assert.equal(await db.user.count({ where: { email: address } }), 0);
    assert.ok(!legacy && !leaked);
  } finally {
    await browser?.close();
    web.kill();
    api.close();
    api.closeAllConnections();
    await db.user.deleteMany({ where: { email: address } });
    assert.equal(await db.user.count({ where: { email: address } }), 0);
    await db.$disconnect();
  }
});
