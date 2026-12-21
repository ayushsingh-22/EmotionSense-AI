import { createGmailEmail } from './gmailEmail.js';
import { randomUUID } from 'node:crypto';
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createResendEmail({ apiKey, from, fetchImpl = fetch, timeoutMs = 10000,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
  // Construction does not contact the provider or block server startup.
  const fail = (message, reasonCode) => Object.assign(new Error(message), { reasonCode });
  return {
    provider: 'resend',
    handlesRetries: true,
    configured: () => Boolean(apiKey && from),
    // Resend uses a static API key (no OAuth refresh), so the check is configuration-only.
    async checkAuth() { if (!apiKey || !from) throw fail('Email provider not configured', 'EMAIL_NOT_CONFIGURED'); return { ok: true }; },
    async send({ to, subject, text }, { beforeAttempt } = {}) {
      if (!apiKey || !from) throw fail('Email provider not configured', 'EMAIL_NOT_CONFIGURED');
      if ([to, subject, from].some(v => typeof v !== 'string' || !v.trim() || /[\x00-\x1f\x7f]/.test(v))
        || /[,;<>]/.test(to) || typeof text !== 'string') throw fail('Invalid email', 'EMAIL_REJECTED');
      const key = randomUUID();
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await sleep(250 * 2 ** (attempt - 1));
        if (beforeAttempt && !(await beforeAttempt())) return { accepted: false, stopped: true };
        let response;
        try {
          response = await fetchImpl('https://api.resend.com/emails', {
            method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
            body: JSON.stringify({ from, to: [to], subject, text, html: `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>` }),
            signal: AbortSignal.timeout(timeoutMs)
          });
        } catch (error) {
          if (attempt < 2) continue;
          throw fail('Email provider request failed', error?.name === 'TimeoutError' ? 'EMAIL_TIMEOUT' : 'EMAIL_NETWORK_ERROR');
        }
        if (response.ok) return { accepted: true };
        if (attempt < 2 && (response.status === 429 || response.status >= 500)) continue;
        throw fail('Email provider request failed', response.status === 401 || response.status === 403
          ? 'EMAIL_AUTH_INVALID' : response.status === 429 ? 'EMAIL_RATE_LIMITED' : 'EMAIL_REJECTED');
      }
    }
  };
}

export function createFakeEmail() {
  const messages = [];
  return { messages, async send(message) { messages.push(structuredClone(message)); return { accepted: true }; } };
}

/** Adapter construction is non-blocking; no provider calls happen at startup. */
export function createEmailAdapter({ env = process.env, fetchImpl = fetch } = {}) {
  const provider = (env.EMAIL_PROVIDER || (String(env.NODE_ENV || '').trim().toLowerCase() === 'production' ? 'gmail' : 'resend')).trim().toLowerCase();
  if (provider === 'gmail') return createGmailEmail({clientId:env.GMAIL_CLIENT_ID,clientSecret:env.GMAIL_CLIENT_SECRET,refreshToken:env.GMAIL_REFRESH_TOKEN,sender:env.GMAIL_SENDER,fromName:env.EMAIL_FROM_NAME || 'MindHaven',fetchImpl});
  if (provider === 'resend') return createResendEmail({apiKey:env.RESEND_API_KEY,from:env.RESEND_FROM,fetchImpl});
  const notConfigured=()=>Object.assign(new Error('Email provider not configured'),{reasonCode:'EMAIL_NOT_CONFIGURED'});
  return {provider:'none',configured:()=>false,checkAuth:async()=>{throw notConfigured()},send:async()=>{throw notConfigured()}};
}
