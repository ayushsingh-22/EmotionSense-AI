# Development and test database

Production is never used for testing. Integration tests may create and clean up synthetic users only on project `fancy-union-28873755`, branch `development` (`br-flat-scene-b3f7jcb4`), endpoint `ep-shiny-fire-b3nfje3k`. The guard checks the configured endpoint and branch pin and the branch, endpoint and project reported by Neon before test writes. It refuses `NODE_ENV=production` and mismatched direct connections. Never use production credentials or URLs for tests.

## Local setup

1. Install Node.js 22 and the dependencies with `npm ci` in both `backend` and `frontend`. Android development uses the project's Gradle wrapper and Android SDK 36.
2. In Neon Console, select the **development** branch and obtain its pooled and direct connection values. Store them only in the git-ignored `backend/.env.test`, with these variable names:

   ```text
   DATABASE_URL=<development pooled connection>
   DIRECT_URL=<development direct connection>
   EXPECTED_NEON_BRANCH_ID=br-flat-scene-b3f7jcb4
   ```

   Do not paste connection values into tickets, logs or source files. Keep your normal application environment separate. The integration runner explicitly loads this file and creates temporary test-only auth secrets; it does not need email provider credentials.
3. Run `npm run test:unit` in `backend`, and `npm test`, `npx tsc --noEmit`, and `npm run build` in `frontend`. Configure the frontend's local origin and backend URL as described in `frontend/.env.local.example`.
4. For real-database integration tests, from `backend` run:

   ```powershell
   node .\scripts\run-dev-integration.mjs
   ```

   This starts the Firebase CLI package's Auth emulator on a temporary loopback port for project `demo-mindhaven`. It runs the guarded suites serially, hides sensitive failure payloads and discards emulator accounts on exit. Run `npm run test:integration -- --firebase-only` for the identity, emergency contact and voice tests. Use an isolated shell without Admin credentials. The runner relies on the Auth server bundled in the locked firebase-tools version. Recheck this entry point when upgrading.

   The normal server requires Firebase. POST /api/auth/bootstrap accepts a verified password-provider bearer token, name and boolean isAdult. GET /api/auth/me resolves the verified Neon profile. Existing incomplete profiles receive PROFILE_REQUIRED. Missing or invalid credentials return 401, verification or profile gates return 403 and dependency outages return 503. Legacy login and account handlers stay mounted behind a closed gate through F5. Only isolated tests invoke the old router for session regression and pre-F3 deletion coverage. Export and deletion require a recent Firebase password sign-in. Do not deploy partial migration phases.

### Firebase website verification

Run `node scripts/run-dev-integration.mjs --web-only` from backend after installing both projects and Playwright Chromium. Leave port 4387 free. This test starts a private Next development server, the backend and a loopback Firebase Auth emulator under the same guarded runner. It uses two isolated Chromium contexts with outbound requests restricted to these three local origins. Browser output, traces, email action URLs and credentials must stay out of logs. It checks registration, unverified login, verification, profile completion, return paths, reload, transient failure handling, sign-out, reset, fresh login, export, password change, logout-all and deletion. Synthetic Neon rows are deleted by the exact test address. The browser harness is separate from the database-only integration suites.

### Account deletion and export

The browser reauthenticates with Firebase and obtains a fresh token. The API requires a password-provider auth_time within five minutes for DELETE /api/auth/account and POST /api/me/export. A recent sign-in qualifies. A token refresh alone does not. Send an empty JSON object to both. POST /api/auth/logout-all revokes all refresh tokens for the caller and the browser signs out. The change-password screen also calls it after updating the password.

Deletion locks the Firebase UID, then reuses the user, emergency-contact and consent locks. The queue insert commits with the Neon cascade. The backend first tries the provider immediately and returns 200 after confirmation or 202 while pending. The running service checks for due jobs at startup and every minute. Each pass processes at most 20. Claims are conditional and backoff grows from one minute to one hour. A sleeping instance resumes on wake. Check aggregate pending count and oldest job age if warnings persist. Resolve provider permission or availability failures without deleting the marker or reassigning a UID. Never log raw job rows.

### Development import rehearsal

From backend use a separate, isolated local Auth emulator with no public traffic. Set NODE_ENV to development, FIREBASE_PROJECT_ID to demo-mindhaven and FIREBASE_AUTH_EMULATOR_HOST to the numeric loopback host and port without a scheme. Leave FIREBASE_SERVICE_ACCOUNT_JSON unset. The CLI reads only the database settings above from .env.test. Run `node scripts/firebase-import.mjs` for counts only. Resolve conflicts or invalid hashes before any write. The emulator alone cannot prove live bcrypt sign-in compatibility.

Only `node scripts/firebase-import.mjs --apply` writes mappings for eligible development users. This sends credentials in hashed form to the local emulator and persists UID mappings in Neon. Do not target ordinary development accounts with a disposable emulator. Use the automated synthetic rehearsal for repeatable tests. Retain emulator state for any explicitly authorized manual import. Never reuse this script for production.

The development branch was created schema-only and its six existing migrations were baselined on 3 November 2026 with `prisma migrate resolve --applied` against its direct connection. `prisma migrate status` reports up to date. A development URL-to-datamodel diff reports only the known 11 `gen_random_uuid()::text` default-expression normalization differences; do not apply that drift output. For any new schema-only clone, verify its schema against each migration before baselining its history; do not repeat resolve on already-baselined migrations.

Apply and verify **new migrations on development first, then production**, using `prisma migrate deploy` only after the appropriate review and approval. Never use production for integration tests. No production migration or production database write is authorized by this guide.

GitHub Actions runs the database-free unit and build checks on pull requests and pushes to `main`; integration tests remain local. Both repositories' workflows use read-only repository permissions.

## Content catalogues

The six published starter entries in `content/catalog.json` supply the owned assets for both environments. Development items reuse those asset rows and retain their own item metadata.

Seed development from `backend`: `node scripts/seed-catalog.mjs --target=development` (dry run), then add `--apply`, then run the dry run again and expect only `UNCHANGED`. The development identity guard remains mandatory, and missing items are never deleted. Production seeding exists in code behind `--target=production --approve-production --env-file=PATH`. It is dry-run by default, and it checks the production guard, the database identity and that every file is live at `PUBLIC_MEDIA_BASE_URL`. Run it only with separate approval.

The development seed uses `content/catalog.development.json` with owned starter media. The draft file is not seeded.
