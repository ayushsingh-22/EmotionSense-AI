import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';

export async function credentials() {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const projectId = 'demo-mindhaven';
  if (!host || !/^127\.0\.0\.1:\d+$/.test(host) ||
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL !== 'http://' + host ||
      process.env.FIREBASE_PROJECT_ID !== projectId || process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw Error('Use npm run test:e2e with a loopback emulator');
  }
  const backend = createRequire(join(process.cwd(), '../backend/package.json'));
  const { initializeApp, getApps } = backend('firebase-admin/app');
  const { getAuth } = backend('firebase-admin/auth');
  const auth = getAuth(getApps().find((app: { name: string }) => app.name === 'browser-tests') ?? initializeApp({ projectId }, 'browser-tests'));
  const email = randomUUID() + '@example.invalid';
  const password = randomUUID();
  await auth.createUser({ email, password, emailVerified: true });
  return { email, password };
}

// Authenticate through the real website. Only the app data is a fixture.
export async function member(page: Page, id: string, fullName: string) {
  const { email, password } = await credentials();
  await page.route('http://localhost:8788/api/**', route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type' };
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (!request.headers().authorization) return route.fulfill({ status: 401, headers, json: {} });
    const path = new URL(request.url()).pathname;
    const json = path === '/api/auth/me' ? { user: { id, fullName } }
      : path === '/api/profile' ? { full_name: fullName, email: 'Fixture' }
      : path.includes('/emergency/check/') ? { hasEmergencyContact: true }
      : { data: [], sessions: [], success: true };
    return route.fulfill({ headers, json });
  });
  await page.goto('/auth/login?returnTo=%2Fprivacy');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/privacy$/);
}
