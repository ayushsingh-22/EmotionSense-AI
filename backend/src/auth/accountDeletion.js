import { lockConsent } from '../wellbeing/consents.js';
import safeLog from '../utils/logger.js';

// Shared with legacy deletion until F5. Always lock in this order.
export async function deleteUserData(tx, id, predicate) {
  for (const key of ['auth-user:' + id, 'emergency-contact:' + id]) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
  }
  await lockConsent(tx, id, 'emergency_alert_sharing');
  return tx.user.deleteMany({ where: { id, ...predicate } });
}

export async function eraseAccount(db, auth, uid, email, options) {
  const queued = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'firebase:' + uid}, 0))::text`;
    const where = { firebaseUid: uid };
    if (await tx.firebaseDeletionJob.findUnique({ where })) return true;
    const row = await tx.user.findUnique({ where, select: { id: true, email: true } });
    if (!row || row.email.trim().toLowerCase() !== email) return false;
    const deleted = await deleteUserData(tx, row.id, { ...where, email: row.email });
    if (deleted.count !== 1) return false;
    // This insert and all cascades either commit together or roll back together.
    await tx.firebaseDeletionJob.create({ data: where });
    return true;
  }, options);
  if (!queued) return 'missing';
  // Never make a provider call until the transaction has committed.
  return await finishDeletion(db, auth, uid) ? 'done' : 'pending';
}

export async function finishDeletion(db, auth, firebaseUid, now = new Date()) {
  const where = { firebaseUid };
  try {
    const job = await db.firebaseDeletionJob.findUnique({ where });
    if (!job) return true;
    const delay = Math.min(3600, 60 * 2 ** Math.min(6, job.attempts));
    // Claim before the network call. A crashed process releases its lease by time.
    const claim = await db.firebaseDeletionJob.updateMany({
      where: { ...where, attempts: job.attempts, nextAttemptAt: { lte: now } },
      data: { attempts: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + delay * 1000) }
    });
    if (!claim.count) return false;
    try { await auth.deleteUser(firebaseUid); }
    catch (err) { if (err.code !== 'auth/user-not-found') throw err; }
    await db.firebaseDeletionJob.deleteMany({ where });
    return true;
  } catch {
    safeLog.warn('Firebase account deletion pending retry');
    return false;
  }
}

export function startDeletionWorker(db, auth) {
  let busy = false;
  async function drain() {
    if (busy) return;
    busy = true;
    try {
      const jobs = await db.firebaseDeletionJob.findMany({
        where: { nextAttemptAt: { lte: new Date() } },
        select: { firebaseUid: true }, orderBy: { nextAttemptAt: 'asc' }, take: 20
      });
      for (const job of jobs) await finishDeletion(db, auth, job.firebaseUid);
    } catch (err) { safeLog.warn({ event: 'auth deletion queue unavailable', code: err?.code, name: err?.name }); }
    finally { busy = false; }
  }
  void drain();
  const timer = setInterval(drain, 60000);
  timer.unref();
  return () => clearInterval(timer);
}
