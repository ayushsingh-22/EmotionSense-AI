import safeLog from '../utils/logger.js';
import { eraseAccount } from './accountDeletion.js';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { NAME_MAX_LENGTH } from '../../../contracts/passwordPolicy.mjs';
import { importedUid } from './firebase.js';

const reject = (res, status, code) => res.status(status).json({ success: false, code });
const unavailable = res => reject(res, 503, 'SERVICE_UNAVAILABLE');
const invalid = res => reject(res, 401, 'UNAUTHENTICATED');
const profile = res => reject(res, 403, 'PROFILE_REQUIRED');
const select = { id: true, fullName: true, emailVerifiedAt: true, email: true, firebaseUid: true };
const complete = row => !!(row?.fullName?.trim() && row.emailVerifiedAt);
const publicUser = ({ id, fullName, emailVerifiedAt }) => ({ id, fullName, emailVerifiedAt });
const normalized = email => email.trim().toLowerCase();
const authFailures = new Set(['auth/argument-error', 'auth/invalid-id-token', 'auth/id-token-expired',
  'auth/id-token-revoked', 'auth/user-disabled', 'auth/user-not-found', 'auth/tenant-id-mismatch']);

function reportFailure(req, event, err, stage) {
  // Pass only diagnostic identifiers through the privacy logger's allowlists.
  const code = err?.name === 'PrismaClientValidationError' ? 'PRISMA_VALIDATION' : err?.code;
  safeLog.error({ event, stage, requestId: req.id, code: code ?? 'UNCLASSIFIED', name: err?.name });
}

export async function bootstrap(db, { uid, email }, body, options, auth, trace = {}) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  for (let attempt = 0; ; attempt++) {
    try {
      trace.stage = 'transaction';
      return await db.$transaction(async tx => {
        trace.stage = 'lock';
        // Same lock order for every initial request. Unique constraints also protect
        // against racing import writes and clients using different UIDs.
        for (const key of ['firebase:' + uid, 'email:' + email]) {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
        }
        trace.stage = 'deletion check';
        if (await tx.firebaseDeletionJob.findUnique({ where: { firebaseUid: uid } })) return null;
        trace.stage = 'mapping';
        const mapped = await tx.user.findUnique({ where: { firebaseUid: uid }, select });
        if (mapped && normalized(mapped.email) !== email) return null;
        if (complete(mapped)) return mapped;
        // A pre-deletion token can have passed verify() before waiting on the lock.
        // Recheck new mappings after the lock, even if the job is already gone.
        if (!mapped) {
          trace.stage = 'provider lookup';
          const provider = await auth.getUser(uid);
          if (provider.disabled || !provider.emailVerified || normalized(provider.email) !== email) return null;
        }
        trace.stage = 'existing user';
        const row = mapped ?? await tx.user.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } }, select
        });
        // Email alone is never authority to claim an existing Neon record.
        if (row && !mapped && (row.firebaseUid || importedUid(row.id) !== uid)) return null;
        const needsProfile = !complete(row);
        if (needsProfile && (body?.isAdult !== true || !name || [...name].length > NAME_MAX_LENGTH)) return null;
        const data = { firebaseUid: uid, fullName: needsProfile ? name : row.fullName,
          emailVerifiedAt: row?.emailVerifiedAt ?? new Date() };
        if (!row) {
          trace.stage = 'create';
          const created = await tx.user.create({ data: { ...data, email }, select });
          trace.stage = 'commit';
          return created;
        }
        trace.stage = 'link';
        const result = await tx.user.updateMany({
          where: { id: row.id, email: row.email, firebaseUid: row.firebaseUid }, data
        });
        trace.stage = 'commit';
        return result.count === 1 ? { ...row, ...data } : null;
      }, options);
    } catch (err) {
      if (attempt >= 2 || !['P2002', 'P2034'].includes(err.code)) throw err;
    }
  }
}

export function createFirebaseIdentity({ db, auth, transactionOptions }) {
  const router = Router();
  const identity = Symbol('verified identity');
  async function verify(req, res, next) {
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') ?? '');
    if (!match) return invalid(res);
    try {
      // Admin verifies the signature, issuer and audience against the pinned project.
      const token = await auth.verifyIdToken(match[1], true);
      const now = Math.floor(Date.now() / 1000);
      if (!token.uid || token.uid !== token.sub || token.firebase?.sign_in_provider !== 'password' ||
          token.firebase.tenant || typeof token.email !== 'string' || !token.email.trim() ||
          ![token.exp, token.iat, token.auth_time].every(Number.isSafeInteger) ||
          token.exp <= now || token.iat > now + 30 || token.auth_time > now + 30) return invalid(res);
      if (token.email_verified !== true) return reject(res, 403, 'EMAIL_VERIFICATION_REQUIRED');
      req[identity] = { uid: token.uid, email: normalized(token.email), authTime: token.auth_time };
      return next();
    } catch (err) {
      if (authFailures.has(err?.code)) return invalid(res);
      reportFailure(req, 'auth verification failed', err);
      return unavailable(res);
    }
  }
  async function resolve(req, res, next) {
    try {
      const { uid, email } = req[identity];
      const row = await db.user.findUnique({ where: { firebaseUid: uid }, select });
      if (!complete(row) || normalized(row.email) !== email) return profile(res);
      req.userId = row.id;
      req.user = { id: row.id, role: 'user' };
      res.locals.profile = publicUser(row);
      return next();
    } catch (err) { reportFailure(req, 'auth lookup failed', err); return unavailable(res); }
  }
  const requireAuth = (req, res, next) => verify(req, res, () => resolve(req, res, next));
  const limit = keyGenerator => rateLimit({ windowMs: 3600000, limit: 10,
    standardHeaders: true, legacyHeaders: false, keyGenerator });
  router.post('/bootstrap', limit(), verify, limit(req => req[identity].uid), async (req, res) => {
    const trace = {};
    try {
      const row = await bootstrap(db, req[identity], req.body, transactionOptions, auth, trace);
      return row ? res.json({ user: publicUser(row) }) : profile(res);
    } catch (err) {
      reportFailure(req, 'auth bootstrap failed', err, trace.stage);
      return unavailable(res);
    }
  });
  router.get('/me', requireAuth, (_req, res) => res.json({ user: res.locals.profile }));
  const recent = req => req[identity] && Math.floor(Date.now() / 1000) - req[identity].authTime <= 300;
  async function accountMetadata(req) {
    if (!recent(req)) return null;
    const record = await auth.getUser(req[identity].uid);
    if (record.disabled || !record.emailVerified || normalized(record.email) !== req[identity].email) return null;
    const iso = value => value ? new Date(value).toISOString() : null;
    return { createdAt: iso(record.metadata.creationTime), lastSignInAt: iso(record.metadata.lastSignInTime) };
  }
  router.post('/logout-all', requireAuth, limit(req => req.userId), async (req, res) => {
    try {
      // Firebase compares auth_time < validSince in whole seconds. Another
      // device may have logged in more recently than this caller.
      const cutoff = Math.floor(Date.now() / 1000) + 1;
      await new Promise(resolve => setTimeout(resolve, cutoff * 1000 - Date.now() + 50));
      await auth.revokeRefreshTokens(req[identity].uid);
      return res.json({ success: true });
    } catch { return unavailable(res); }
  });
  router.delete('/account', limit(), verify, limit(req => req[identity].uid), async (req, res) => {
    if (!recent(req)) return reject(res, 403, 'REAUTH_REQUIRED');
    if (Object.keys(req.body ?? {}).length || Object.keys(req.query).length) return reject(res, 400, 'INVALID_REQUEST');
    try {
      const { uid, email } = req[identity];
      const result = await eraseAccount(db, auth, uid, email, transactionOptions);
      if (result === 'missing') return invalid(res);
      return res.status(result === 'pending' ? 202 : 200).json({ success: true, pending: result === 'pending' });
    } catch { return unavailable(res); }
  });
  // Keep the legacy router mounted for isolated regression tests until F5.
  router.use((_req, res) => reject(res, 404, 'NOT_FOUND'));
  return { router, requireAuth, accountMetadata };
}
