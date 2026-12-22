# Firebase authentication verification ledger

## F0 · PASS · 2026-12-22

Branch feature/firebase-auth, baseline 0b4b30e. Local commit subject `firebase-auth: F0 — PASS`. Scope is [the plan](../FIREBASE_AUTH_PLAN.md) and this ledger only.

- Read-only inventory covered backend identity and ownership, website session and raw requests, policies, legacy tests, export, deletion, console and rollback. No app, schema, credential, console or deployment changes.
- Verified Neon control-plane endpoint ownership first, then backend/tests/devDbGuard.js with development test configuration and server-reported identity. Project fancy-union-28873755, branch br-flat-scene-b3f7jcb4, endpoint ep-shiny-fire-b3nfje3k. Aggregate SELECT only. Two users, zero missing or empty hashes, zero unverified. No production access.
- Backend npm run test:unit passed 306/306. Frontend npm test passed 86/86. Zero skipped or cancelled. No Firebase user operations. F0 has no Firebase integration code. Emulator suites start in F1.
- Independent disk review pass 1 found that API_JWT_SECRET also protects pagination. Corrected the retention matrix, clarified the unused web limiter, emergency adapter consumers, Playwright setup and export wording. Pass 2 checked the revised document against source, F0 coverage, SQL scope and sensitive-output scan. No implementation changes.
- Decisions proposed for review include removing NextAuth, checking revocation on all protected requests, gating legacy handlers, trusted import-only linking, and separately approving durable deletion retries in F3. No approval inferred.

**STOP after F0.** Await approval to start F1. Recheck branch/status and development identity. Present exact migration SQL and wait for separate approval before database changes. Never run a production migration or import here. F2–F4 pending. F5 locked until explicit “start F5”.
