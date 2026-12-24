import { test, expect } from '@playwright/test';

for (const signup of [true, false]) {
  test(signup ? 'Google signup requires an adult profile' : 'Google login returns without bootstrap', async ({ page }) => {
    // The emulator form works without third-party styles or Material scripts.
    await page.context().route(/^https:\/\/(unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//, route => route.abort());
    // Replace Google's external iframe transport in this test only. Keep the
    // SDK popup, emulator account picker and Firebase credential exchange.
    const origin = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
    if (!origin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw Error('Emulator required');
    await page.addInitScript(emulator => {
      if (window !== window.top) return;
      const frame = {
        register(event: string, receive: (event: unknown) => void) {
          if (event !== 'authEvent') return;
          window.addEventListener('message', e => {
            if (e.origin === emulator && e.data?.eventType === 'sendAuthEvent') receive(e.data.data);
          });
        },
        restyle: async () => {},
        ping: async (done: () => void) => done(),
        send: () => {}
      };
      const context = { open: async () => frame };
      Object.assign(window, { gapi: { iframes: { Iframe: class {}, getContext: () => context } } });
    }, origin);
    await page.context().route(origin + '/emulator/auth/handler**', async route => {
      const response = await route.fetch();
      const html = await response.text();
      const relay = html.replace('var sent = false;', 'opener.postMessage({eventType:"sendAuthEvent", data:{authEvent}}, "http://localhost:4381"); return cb();');
      await route.fulfill({ response, body: relay });
    });
    let ready = !signup;
    let writes = 0;
    await page.route('http://localhost:8788/api/**', route => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type' };
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const path = new URL(req.url()).pathname;
      if (path === '/api/auth/me' && !ready) return route.fulfill({ status: 403, headers, json: { code: 'PROFILE_REQUIRED' } });
      if (path === '/api/auth/bootstrap') {
        writes++;
        ready = req.postDataJSON().isAdult === true && req.postDataJSON().name === 'Fixture';
      }
      return route.fulfill({ headers, json: { user: { id: 'fixture', fullName: 'Fixture' }, data: [] } });
    });
    await page.goto('/auth/' + (signup ? 'signup' : 'login') + '?returnTo=%2Fprivacy');
    const opened = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    const popup = await opened;
    await popup.waitForLoadState('domcontentloaded');
    await popup.locator('#add-account-button').click();
    await popup.locator('#autogen-button').click();
    await popup.locator('#sign-in').click();
    await expect.poll(() => popup.isClosed()).toBe(true);
    if (signup) {
      await page.locator('#name').fill('Fixture');
      await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
      await page.getByRole('checkbox', { name: 'I am 18 or older' }).check();
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
    }
    await expect(page).toHaveURL(/\/privacy$/);
    expect(writes).toBe(signup ? 1 : 0);
  });
}
