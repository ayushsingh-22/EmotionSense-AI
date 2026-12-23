# Firebase identity cutover

> **Historical F4 procedure.** The initial production cutover is complete. F5 has been applied only on development. Running Prisma migrate deploy from this revision against production would also attempt the destructive F5 migration. Do not run the commands below against the live service or repeat the import. Production cleanup requires separate approval.

Operator procedure for a separately authorized production window. No production operations have been performed. Keep the website and API in maintenance mode through reconciliation and smoke testing. Disable automatic deploys, stop writers including scheduled jobs, drain old instances and record both previous release IDs and the current database restore point. Confirm a tested recovery procedure, review the [privacy proposal](verification/FIREBASE_PRIVACY_PROPOSAL.diff) with the owner and resolve disclosure requirements before transferring identity data. Keep Android paused. Use Node 22 and the reviewed lockfiles.

## 1. Configure Firebase

1. In Project settings → General match project mindhaven-25b27, number 2747641324 and web app 1:2747641324:web:945b4e2b026b2d8141a4c9. Get the web configuration there. Keep client account creation disabled during import under Authentication → Settings → User actions. Verify that no other identity writers are running. If client creation cannot be disabled, stop until an equivalent freeze is verified.
2. Authentication → Sign-in method → Email/Password → enable password sign-in and leave email-link sign-in off. Under Settings → Authorized domains add the exact canonical web hostname and any separately approved host. Under User actions enable email enumeration protection. Under Password policy choose Require and set minimum length to 12. Review existing-user upgrade behavior.
3. Authentication → Templates → Email address verification → Edit → Customize action URL. Set the canonical HTTPS website origin followed by `/auth/action`. Confirm Password reset uses the same [custom handler](https://firebase.google.com/docs/auth/custom-email-handler). Only verification and reset are implemented. Keep email changes disabled in the product. Check sender, localization and template branding. Exclude action query strings from all analytics and request logs. Never capture an action URL.
4. Google Cloud Console → APIs & Services → Credentials → web app key → Application restrictions → Websites. Add only the approved HTTPS origins with `/*`. Review shared consumers. Under API restrictions retain the required [Firebase APIs](https://firebase.google.com/docs/projects/api-keys) including Identity Toolkit and Token Service. Save.
5. Use a dedicated least-privilege Firebase Authentication service identity. Provision its JSON in a secure location outside the repository and synced folders. Restrict access to the operator and service. Keep admin material out of Vercel, clients and recordings.

## 2. Stage environment without deploying

| Target | Names |
| --- | --- |
| Render backend | FIREBASE_PROJECT_ID, FIREBASE_SERVICE_ACCOUNT_JSON |
| Vercel Production | NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID, NEXT_PUBLIC_FIREBASE_APP_ID, NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID, NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, NEXT_PUBLIC_API_URL |
| Must be absent in deployment | FIREBASE_AUTH_EMULATOR_HOST, NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL |

In an isolated operator PowerShell process with no transcript, load the credential in memory only for the authorized window. This is never needed for development tests.

```powershell
$keyPath = Read-Host 'Protected service account file path'
$env:FIREBASE_PROJECT_ID = 'mindhaven-25b27'
$env:FIREBASE_SERVICE_ACCOUNT_JSON = [Convert]::ToBase64String([IO.File]::ReadAllBytes($keyPath))
```

Render → backend service → Environment → Add Environment Variable. Use the pinned project ID and the secret manager's protected transfer of standard single-line base64 of the entire UTF-8 JSON, without quotes. Choose Save only. Never display the encoded value or use an online encoder. Close the operator process after use. Vercel → project → Settings → Environment Variables → Production. Map the corresponding web config fields and existing backend origin before rebuilding. Keep database, CORS, Gmail/Resend, AI, cron, rate and API_JWT_SECRET settings intact. Preserve old release settings for rollback including NextAuth. No service account in frontend builds.

## 3. Apply only the two additive migrations

Use a clean operator workspace with no dotenv files, isolated production secrets and the locked Prisma 5.22 CLI from backend. Never point dev-migrate.mjs, test runners or .env.test at production. Resolve the intended production project, branch and direct endpoint independently in Neon Console. Reject either development identifier. Check DATABASE_URL and DIRECT_URL match the intended endpoint after stripping the pooler suffix, use TLS with certificate verification and ensure DIRECT_URL is direct. Compare the following results in a private session to the approved control-plane record. Stop on nulls or any mismatch.

```sql
SELECT current_setting('neon.project_id', true),
       current_setting('neon.branch_id', true),
       current_setting('neon.endpoint_id', true);
SELECT migration_name, checksum, finished_at, rolled_back_at
FROM _prisma_migrations ORDER BY started_at;
```

Require all eight predecessors applied with matching file SHA-256, no unresolved failures, drift or unexpected pending entries. Reject BOM and CRLF. Verify the SHA-256 of each prisma/migrations subdirectory's migration.sql.

| Migration | SHA-256 |
| --- | --- |
| 20261222120000_firebase_uid | B8F80FE0EF404C177F12CA6DEB9DCFB2CF82D349B1DE8D372BE4EB3740A081B0 |
| 20261223010000_firebase_deletion_jobs | 4C8D7011998BEA7B5F04608593D14A7FF78F704F9EDA103C2905AC57D85224A6 |

From backend run the following once after approval. Capture exit status only and suppress raw output in the operator shell. Prisma [deploy](https://www.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production) applies **all** pending files. Each file relies on one transaction with local timeouts. Do not split, EXPLAIN, edit or paste individual statements into the editor.

```powershell
& .\node_modules\.bin\prisma.cmd migrate deploy --schema=../prisma/schema.prisma *> $null
if ($LASTEXITCODE -ne 0) { throw 'Stop and inspect migration history privately' }
```

Repeat identity and history checks. Require ten completed entries, matching checksums, zero pending and zero unresolved. Verify nullable text users.firebase_uid, valid unique users_firebase_uid_key on that column, and an empty firebase_deletion_jobs with a text primary key on firebase_uid, created_at, next_attempt_at and attempts. Check unchanged user count and zero initial mappings. On lock timeout or drift, pause for DBA review before any retry. Never use db push, reset, automatic resolve or destructive SQL.

## 4. Import under the write freeze

The repository CLI is deliberately emulator-only. The following is a separate operator example for review in a secure release workspace. Save the fenced module as operator-import.mjs under backend only in that isolated workspace. Inject EXPECTED_PROJECT, EXPECTED_BRANCH and EXPECTED_ENDPOINT from the independently verified production control-plane record, plus DIRECT_URL and the two Render variables. Require an initially empty Auth directory, or a documented inventory from this exact interrupted run. Confirm only this operator can write. [Admin import](https://firebase.google.com/docs/auth/admin/import-users) can overwrite a matching UID. Stop on unexpected accounts or concurrent writes. Never export a file of hashes.

```js
import { PrismaClient } from '@prisma/client';
import { firebaseAuth, importedUid, PROJECT } from './src/auth/firebase.js';
import assert from 'node:assert/strict';

const e = process.env;
const apply = process.argv[2] === '--apply';
let db;
async function lookup(fn) {
  try { return await fn(); }
  catch (err) { if (err.code === 'auth/user-not-found') return null; throw err; }
}
async function run() {
  assert(process.argv.length === (apply ? 3 : 2));
  assert(e.NODE_ENV === 'production' && e.FIREBASE_PROJECT_ID === PROJECT);
  assert(!('FIREBASE_AUTH_EMULATOR_HOST' in e));
  const target = [e.EXPECTED_PROJECT, e.EXPECTED_BRANCH, e.EXPECTED_ENDPOINT];
  assert(target.every(Boolean) && target[1] !== 'br-flat-scene-b3f7jcb4' &&
    target[2] !== 'ep-shiny-fire-b3nfje3k');
  const url = new URL(e.DIRECT_URL);
  assert(url.hostname.endsWith('.aws.neon.tech') && url.hostname.split('.')[0] === target[2]);
  db = new PrismaClient({ datasourceUrl: e.DIRECT_URL, log: [] });
  const [actual] = await db.$queryRaw`SELECT current_setting('neon.project_id',true) p,
    current_setting('neon.branch_id',true) b, current_setting('neon.endpoint_id',true) x`;
  assert.deepEqual([actual.p, actual.b, actual.x], target);
  assert.equal(await db.firebaseDeletionJob.count(), 0);
  const auth = firebaseAuth();
  const rows = await db.user.findMany({select: {id:true,email:true,emailVerifiedAt:true,
    passwordHash:true,firebaseUid:true}});
  const totals = {total:rows.length, mapped:0, missing:0, unverified:0, pending:0, imported:0, recovered:0};
  const seen = new Set();
  for (const row of rows) {
    const {id, passwordHash, emailVerifiedAt, firebaseUid} = row;
    const uid = importedUid(id);
    const email = row.email.trim().toLowerCase();
    assert(email && !seen.has(email));
    seen.add(email);
    const emailVerified = !!emailVerifiedAt;
    if (!emailVerified) totals.unverified++;
    if (!passwordHash) totals.missing++;
    else assert(/^\$2[aby]\$(0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/.test(passwordHash));
    const matches = u => u && !u.disabled && u.uid === uid &&
      u.email?.toLowerCase() === email && u.emailVerified === emailVerified;
    const a = await lookup(() => auth.getUser(uid));
    const b = await lookup(() => auth.getUserByEmail(email));
    if (a || b || firebaseUid) assert(matches(a) && matches(b));
    if (firebaseUid) { assert.equal(firebaseUid, uid); totals.mapped++; continue; }
    totals.pending++;
    if (!apply) continue;
    if (!a) {
      const record = {uid, email, emailVerified};
      if (passwordHash) record.passwordHash = Buffer.from(passwordHash, 'utf8');
      const result = await auth.importUsers([record], {hash:{algorithm:'BCRYPT'}});
      assert(result.successCount === 1 && !result.failureCount);
      totals.imported++;
    } else totals.recovered++;
    assert(matches(await auth.getUser(uid)) && matches(await auth.getUserByEmail(email)));
    const changed = await db.user.updateMany({where:{id, firebaseUid:null,
      email:row.email, passwordHash, emailVerifiedAt},data:{firebaseUid:uid}});
    assert.equal(changed.count, 1);
  }
  console.log(JSON.stringify({apply,...totals}));
}
try { await run(); }
catch { console.error('Import stopped. Reconcile before retry.'); process.exitCode = 1; }
finally { await db?.$disconnect(); }
```

1. Set NODE_ENV to production in that isolated process. Run `node operator-import.mjs` with no flags. A nonzero exit blocks apply. Check the aggregate inventory against Neon, including missing hashes and verification state. Privately reconcile any provider-only records or duplicate normalized addresses. Do not link by email alone.
2. After review run `node operator-import.mjs --apply` once. On interruption return to the no-flag inventory before resuming. Recover only known matching identities created by this run. Provider import and Neon updates cannot form one atomic transaction.
3. Run `node operator-import.mjs` again. Require pending zero, mapped equal to total and matching provider count. Missing-hash users use password reset, then email verification if needed. Preserve all UUID relationships. Live bcrypt sign-in and mail delivery require operator smoke tests. The emulator only proved imported hash retention. Remove the temporary module and close the privileged shell.

## 5. Deploy in order

Deploy the reviewed Render backend first. Generate the Prisma client from the root schema. Verify startup, health, Auth configuration, CORS and deletion retry worker. Require unauthorized responses for anonymous protected requests and disabled legacy login. Then rebuild and deploy the same release on Vercel. Check the production bundle checks, domain and action routing. Keep traffic held until both versions agree. Old browsers will need a reload and a fresh login. Re-enable client account creation for the controlled smoke window after reconciliation.

## 6. Operator smoke and release

- Confirm a consenting existing user can use their previous password and still sees only their original data. Verify unverified gating and missing-hash recovery where applicable.
- With a disposable operator account, sign up with a display name, adult confirmation and compliant password. Check resend cooldown, delivery, verification in another browser, login, profile completion and return to the original page. Refresh and confirm persistence. Test forgot/reset, generic credential errors and an expired action.
- Exercise chat history, mood, journal and calendar, consent denial and acceptance, emergency contacts, activities, feedback, preferences, insights and recommendations. Verify support first during distress and after reload. Use only a consenting controlled recipient for any manual alert. Check Gmail/Resend delivery separately from Firebase mail.
- Export after reauthentication. Inspect privately for account timestamps and own data only. Change password and sign back in. Check two devices, single logout and sign-out on all devices including reload. Reauthenticate and delete only the disposable account. Verify scoped Neon cleanup, removal in Auth and no pending job. A 202 means identity deletion is pending. Monitor queue age and attempts until drained.
- Check auth errors, rate limits, service latency and worker health. Record counts only. Reopen traffic and resume scheduled tasks after sign-off. Keep old tables and environment settings through stabilization.

## 7. Rollback

Close traffic and client account creation, stop writers, preserve the queue and record the failure boundary. Before any live identity changes, restore the previous backend and website together behind maintenance mode, restore their environment and templates, smoke test and reopen. Leave both additive migrations in place. Quarantine imported identities and disable provider access until reconciled.

After users can change passwords, sign up, revoke sessions or delete accounts, **hold traffic**. Old hashes and sessions can be stale or unsafe. Prefer a forward fix. Before any authorized legacy restart invalidate legacy sessions and pending challenges, force secure recovery for affected accounts, reconcile Firebase-only signups and pending deletions, and verify that deleted data stays deleted. Never restore a database snapshot over newer user data or silently re-enable old credentials. Keep the privacy decision and operator audit record. No F5 cleanup without explicit authorization.
