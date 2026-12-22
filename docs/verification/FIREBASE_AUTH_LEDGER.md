# Firebase authentication verification ledger

## F0 · PASS · 2026-12-22

Branch feature/firebase-auth, baseline 0b4b30e. Local commit subject `firebase-auth: F0 — PASS`. Scope is [the plan](../FIREBASE_AUTH_PLAN.md) and this ledger only.

- Read-only inventory covered backend identity and ownership, website session and raw requests, policies, legacy tests, export, deletion, console and rollback. No app, schema, credential, console or deployment changes.
- Verified Neon control-plane endpoint ownership first, then backend/tests/devDbGuard.js with development test configuration and server-reported identity. Project fancy-union-28873755, branch br-flat-scene-b3f7jcb4, endpoint ep-shiny-fire-b3nfje3k. Aggregate SELECT only. Two users, zero missing or empty hashes, zero unverified. No production access.
- Backend npm run test:unit passed 306/306. Frontend npm test passed 86/86. Zero skipped or cancelled. No Firebase user operations. F0 has no Firebase integration code. Emulator suites start in F1.
- Independent disk review pass 1 found that API_JWT_SECRET also protects pagination. Corrected the retention matrix, clarified the unused web limiter, emergency adapter consumers, Playwright setup and export wording. Pass 2 checked the revised document against source, F0 coverage, SQL scope and sensitive-output scan. No implementation changes.
- Decisions proposed for review include removing NextAuth, checking revocation on all protected requests, gating legacy handlers, trusted import-only linking, and separately approving durable deletion retries in F3. No approval inferred.

**STOP after F0.** Await approval to start F1. Recheck branch/status and development identity. Present exact migration SQL and wait for separate approval before database changes. Never run a production migration or import here. F2–F4 pending. F5 locked until explicit “start F5”.
## F1 · SQL approval pending · 2026-12-22

F1 start authorized. Prepared local migration 20261222120000_firebase_uid, integrity test and migration-specific verification. SHA-256 `b8f80fe0ef404c177f12ca6deb9dcfb2cf82d349b1de8d372be4eb3740a081b0`. Migration integrity 11/11. Control plane and read-only runner independently confirmed the pinned development identity. Eight applied migrations, no drift or failures, only the proposed migration pending.

Approval received for the exact SQL. Rechecked the pinned control-plane and database identities, then used dev-migrate.mjs --execute with the explicit branch pin. Post-deploy verification found nine applied, none pending, no drift or unresolved failures, nullable TEXT and a valid unique index. Prisma 5.22 validation and client generation passed. No migration outside development.

- Firebase Admin uses a single project-pinned instance, validates credentials before serving production traffic and refuses deployed emulator settings. All protected routes check revocation. Bootstrap serializes UID and normalized email and permits linking only with the deterministic import UID. Verified profiles keep the original Neon UUID. No domain handler or frontend changes.
- Legacy routes stay mounted but fail closed in service mode. Isolated legacy regression tests retain old session/password operations until F5. F2 must replace the web bridge. F3 still owns export reauthentication, deletion and account operations. This intermediate backend is incompatible with the current website.
- The default development import dry run against an empty loopback emulator reported 2 eligible, 0 missing, 0 invalid, 0 conflicts and 0 imports. Only scoped synthetic fixtures exercised apply. The emulator preserved the bcrypt bytes and verification states. Its own sign-in hashing differs from production, so operator cutover must validate an imported account. No real Firebase calls, credential access or configuration changes.
- Independent disk review pass 1 found remaining emergency and voice identity stubs, stale fixture imports, branch-only warm-up validation and imprecise test totals. Updated those fixtures to use the emulator, removed unused legacy initialization, verified all three Neon identifiers during warm-up and excluded suite containers from test counts. Added a byte-level import check. Focused Firebase, emergency and voice tests passed 8/8.
- Review pass 2 re-read initialization, middleware, all four protected mounts, legacy isolation, import and migration guards. Verified the approved checksum and staged scope. No outstanding F1 defects found. Node 22 is now the backend minimum for the selected Admin SDK and emulator tooling. The CLI Auth server entry point is internal to the locked development dependency.
- Final verification on 2026-12-22 passed backend npm run test:unit 309/309, frontend npm test 86/86, and backend scripts/run-dev-integration.mjs 122/122 across ten files, zero skipped. Earlier 126 included four suite containers. Tested token boundaries, revocation, UUID ownership, profile gating, concurrent first login, missing hashes, collision refusal and retry. Scoped post-run counts were zero users, sessions and challenges. The two original development accounts remain unmapped. Staged diff check passed.

Local commit subject `firebase-auth: F1 ? PASS`. Resume at F2 website sign-in. Recheck branch and environment first. No production deployment, push, F2 work or F5 authorization in this phase.
