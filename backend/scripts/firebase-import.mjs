import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { assertSafeTestDatabase } from '../tests/devDbGuard.js';
import { DEMO, firebaseAuth, firebaseOptions, importedUid } from '../src/auth/firebase.js';

const bcrypt = /^\$2[aby]\$(0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/;
async function lookup(operation) {
  try { return await operation(); }
  catch (err) { if (err.code === 'auth/user-not-found') return null; throw err; }
}

// Development only. Never accept an externally supplied Firebase client.
export async function importDevelopmentUsers(db, { apply = false, ids } = {}) {
  if (process.env.FIREBASE_PROJECT_ID !== DEMO || !process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      firebaseOptions(process.env).projectId !== DEMO) throw Error('Loopback emulator required');
  await assertSafeTestDatabase(db);
  const auth = firebaseAuth();
  const counts = { total: 0, mapped: 0, missing: 0, invalid: 0, unverified: 0,
    conflicts: 0, eligible: 0, recovered: 0, imported: 0, failed: 0 };
  // One record per call keeps partial failures isolated. Freeze external signups
  // while importing. Never overwrite a provider record on a retry.
  const rows = await db.user.findMany({
    where: ids ? { id: { in: ids } } : {},
    select: { id: true, firebaseUid: true, passwordHash: true, email: true, emailVerifiedAt: true }
  });
  for (const row of rows) {
    counts.total++;
    if (!row.emailVerifiedAt) counts.unverified++;
    if (!row.passwordHash) counts.missing++;
    if (row.firebaseUid) { counts.mapped++; continue; }
    if (row.passwordHash && !bcrypt.test(row.passwordHash)) { counts.invalid++; continue; }
    const uid = importedUid(row.id);
    const email = row.email.trim().toLowerCase();
    const emailVerified = !!row.emailVerifiedAt;
    const matches = user => user?.uid === uid && user.email?.toLowerCase() === email &&
      user.emailVerified === emailVerified && !user.disabled;
    const byUid = await lookup(() => auth.getUser(uid));
    const byEmail = await lookup(() => auth.getUserByEmail(email));
    if ((byUid || byEmail) && !(matches(byUid) && matches(byEmail))) {
      counts.conflicts++;
      continue;
    }
    counts.eligible++;
    if (!apply) continue;
    if (!byUid) {
      const record = { uid, email, emailVerified };
      if (row.passwordHash) record.passwordHash = Buffer.from(row.passwordHash, 'utf8');
      const result = await auth.importUsers([record], { hash: { algorithm: 'BCRYPT' } });
      if (result.successCount !== 1 || result.failureCount) { counts.failed++; continue; }
    }
    if (!matches(await auth.getUser(uid))) { counts.failed++; continue; }
    const updated = await db.user.updateMany({
      where: { id: row.id, firebaseUid: null, email: row.email,
        passwordHash: row.passwordHash, emailVerifiedAt: row.emailVerifiedAt },
      data: { firebaseUid: uid }
    });
    if (!updated.count) counts.conflicts++;
    else if (byUid) counts.recovered++;
    else counts.imported++;
  }
  return counts;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--apply')) throw Error('Invalid options');
  const settings = dotenv.parse(readFileSync(new URL('../.env.test', import.meta.url)));
  for (const key of ['DATABASE_URL', 'DIRECT_URL', 'EXPECTED_NEON_BRANCH_ID']) {
    if (!settings[key]) throw Error('Missing development configuration');
    process.env[key] = settings[key];
  }
  const db = new PrismaClient({ datasourceUrl: settings.DATABASE_URL });
  try {
    const counts = await importDevelopmentUsers(db, { apply: args.length === 1 });
    console.log(JSON.stringify({ dryRun: !args.length, ...counts }));
    if (counts.failed || counts.conflicts || counts.invalid) process.exitCode = 1;
  } finally { await db.$disconnect(); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(() => { console.error('Development import stopped. Check emulator and database guards.'); process.exitCode = 1; });
}
