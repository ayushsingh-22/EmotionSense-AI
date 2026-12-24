// Privacy logger: every line is JSON containing ONLY allowlisted, non-personal fields.
// Anything else passed in (strings, messages, bodies, emails, stacks) is dropped.
const allowedNames = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'PrismaClientKnownRequestError', 'PrismaClientInitializationError', 'AbortError']);
const allowedProviders = new Set(['gmail', 'gemini', 'groq', 'google', 'sarvam', 'murf', 'resend', 'huggingface']);
const allowedCodes = new Set([
  'P1000', 'P1002', 'P1010', 'P1011', 'P2003', 'P2010', 'P2011', 'P2021', 'P2022', 'P2034',
  'auth/insufficient-permission', 'auth/internal-error', 'auth/invalid-credential', 'auth/project-not-found',
  'app/invalid-credential', 'app/network-error', 'PRISMA_VALIDATION', 'UNCLASSIFIED',
  'UNAUTHENTICATED', 'RATE_LIMITED', 'VALIDATION_FAILED', 'EXPORT_TOO_LARGE', 'P1001', 'P1008', 'P2002', 'P2024', 'P2028',
  'REQUEST_REJECTED', 'PROCESSING_FAILED', 'NO_RISK', 'BELOW_THRESHOLD', 'ALERTS_DISABLED', 'CONTACT_MISSING', 'CONTACT_CHANGED',
  'NOTIFY_DISABLED', 'CONTACT_ADDRESS_MISSING', 'CONSENT_MISSING', 'CONSENT_WITHDRAWN',
  'CONTACT_LOOKUP_FAILED', 'CONSENT_CHECK_FAILED', 'DISPATCH_FAILED',
  // Emergency email delivery outcomes
  'EMAIL_NOT_CONFIGURED', 'EMAIL_AUTH_INVALID', 'EMAIL_AUTH_UNAVAILABLE', 'EMAIL_REJECTED', 'EMAIL_RATE_LIMITED', 'EMAIL_TIMEOUT', 'EMAIL_NETWORK_ERROR', 'EMAIL_DELIVERY_FAILED'
]);
const allowedProviderCodes = new Set(['tls_certificate_error','provider_network_error','rate_limit_exceeded','invalid_api_key','invalid_request_error','model_decommissioned','model_not_found','insufficient_quota','authentication_error','permission_error','server_error','rate_limit_error']);
// Non-PII events. Phase 2C-6 data export uses the 'data export ...' events.
const allowedEvents = new Set([
  'auth verification failed', 'auth lookup failed', 'auth bootstrap failed', 'auth deletion queue unavailable',
  'gmail refresh token invalid', 'email configuration incomplete',
  'data export completed', 'data export denied', 'data export too large', 'data export rate limited', 'data export failed',
  'recommendation run created', 'recommendation selected', 'recommendation history cleared', 'recommendation retention purge',
  'http request',
  'emergency alert skipped', 'emergency alert accepted', 'emergency audit failed', 'email provider check', 'emergency alert delivery failed'
]);
const allowedMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);
const allowedTriggers = new Set(['startup', 'endpoint']);

/**
 * A route is logged only as a *template* (e.g. /api/me/journals/:id). Reject
 * anything that could carry personal data: '@', query strings, or segments that
 * look like ids (UUIDs, long hex/digit runs).
 */
export function safeRoute(route) {
  if (typeof route !== 'string' || route.length > 150 || !/^\/[A-Za-z0-9_\-/:.]*$/.test(route) || route.includes('@')) return null;
  const idLike = s => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s) || /^[0-9a-f]{16,}$/i.test(s) || /^\d{4,}$/.test(s);
  return route.split('/').some(idLike) ? null : route;
}

function fields(args) {
  const out = {};
  for (const value of args) {
    if (!value || typeof value !== 'object') continue;
    if (allowedEvents.has(value.event)) out.event = value.event;
    if (allowedMethods.has(value.method)) out.method = value.method;
    if (typeof value.ok === 'boolean') out.ok = value.ok;
    // Recommendation fields: never feelings, energy, distress or content titles.
    if (typeof value.rulesVersion === 'string' && /^rules-v\d+(\.\d+)?$/.test(value.rulesVersion)) out.rulesVersion = value.rulesVersion;
    if (Number.isInteger(value.itemCount) && value.itemCount >= 0 && value.itemCount <= 3) out.itemCount = value.itemCount;
    if (typeof value.personalized === 'boolean') out.personalized = value.personalized;
    if (Number.isInteger(value.position) && value.position >= 1 && value.position <= 3) out.position = value.position;
    if (Number.isInteger(value.count) && value.count >= 0 && value.count <= 10000000) out.count = value.count;
    if (allowedTriggers.has(value.trigger)) out.trigger = value.trigger;
    const route = safeRoute(value.route);
    if (route) out.route = route;
    const status = value.status ?? value.statusCode ?? value.response?.status;
    if (Number.isInteger(status) && status >= 100 && status <= 599) out.status = status;
    if (['transaction', 'lock', 'deletion check', 'mapping', 'provider lookup', 'existing user', 'create', 'link', 'commit'].includes(value.stage)) out.stage = value.stage;
    if (allowedCodes.has(value.code)) out.code = value.code;
    if (Number.isInteger(value.durationMs) && value.durationMs >= 0 && value.durationMs <= 3600000) out.durationMs = value.durationMs;
    if (typeof value.requestId === 'string' && /^[0-9a-f-]{36}$/i.test(value.requestId)) out.requestId = value.requestId;
    if (allowedNames.has(value.name)) out.errorName = value.name;
    if (allowedProviders.has(value.provider)) out.provider = value.provider;
    for (const key of ['providerErrorCode', 'providerErrorType']) if (allowedProviderCodes.has(value[key])) out[key] = value[key];
  }
  return out;
}
const emit = (level, args) => console[level === 'error' ? 'error' : 'log'](JSON.stringify({ level, ...fields(args) }));
export const safeError = (...args) => emit('error', args);
const logger = {
  log: (...args) => emit('info', args), info: (...args) => emit('info', args),
  warn: (...args) => emit('warn', args), error: (...args) => safeError(...args),
  debug: (...args) => emit('debug', args), writeToFile: () => {}
};
export default logger;
