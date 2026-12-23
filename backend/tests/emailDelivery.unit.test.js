import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createResendEmail } from '../src/auth/emailService.js';

const EMAIL = 'otp-recipient@invalid.test', SENDER = 'sender@invalid.test';
test('Resend refuses unsafe headers before transport', async () => {
  let calls = 0;
  const message = { to: EMAIL, subject: 'Check', text: 'Fixture' };
  for (const key of ['from', 'to', 'subject']) {
    const bad = 'x\r\nBcc: hidden';
    const adapter = createResendEmail({ apiKey: randomUUID(), from: key === 'from' ? bad : SENDER,
      fetchImpl: async () => { calls++; return { ok: true }; } });
    await assert.rejects(adapter.send({ ...message, [key]: bad }), { reasonCode: 'EMAIL_REJECTED' });
  }
  assert.equal(calls, 0);
});

test('Resend backs off with one delivery key and stops retries on withdrawal', async () => {
  const delays = [], keys = [];
  const adapter = createResendEmail({ apiKey: randomUUID(), from: SENDER, sleep: async n => delays.push(n),
    fetchImpl: async (_, opts) => {
      keys.push(opts.headers['Idempotency-Key']);
      return { ok: false, status: 503 };
    } });
  const result = await adapter.send({ to: EMAIL, subject: 'Check', text: 'Fixture' },
    { beforeAttempt: async () => keys.length < 2 });
  assert.deepEqual(result, { accepted: false, stopped: true });
  assert.deepEqual(delays, [250, 500]);
  assert.ok(keys[0] && keys.length === 2 && keys[0] === keys[1]);
});