# Talk emergency alerts

## Where the decision happens

1. Talk requires a signed-in user. Starting a session checks for a saved contact. A contact can exist with notifications off. An unsent draft, a failed session setup or a client/network failure before the POST has no server alert event. Transcription alone does not dispatch.
2. The server checks the Firebase ID token, verification, completed profile and matching account. It looks up `users.firebase_uid` and binds `users.id` as the request user. A conflicting client ID or an unowned session is rejected. Voice also requires current voice consent, supported audio up to 10 MiB and a nonempty transcription. Text must be nonempty and at most 5,000 characters.
3. Before evaluation, the global limit defaults to 1,000 per IP per 15 minutes and failed authentication to 60 per IP per 15 minutes. Paid AI routes share per-user limits of 20 per minute and 500 per 24 hours. Check `RATE_LIMIT_GLOBAL_PER_15MIN`, `RATE_LIMIT_AUTH_FAILURES_PER_15MIN`, `RATE_LIMIT_AI_PER_MIN` and `RATE_LIMIT_AI_PER_DAY`. There is no separate emergency email cooldown, queue or guaranteed replay.
4. [All four Talk handlers](../backend/src/routes/chatRoutes.js) check the original text or transcription and English translation. Translation, session creation, history lookup and emotion analysis can delay dispatch. Failed translation can leave only the original language available. A single high match wins regardless of emotion. Medium requires the lowercased emotion to contain `sad` or `angry`. The literal label `anger` does not qualify. Confidence has no threshold.
5. The [complete default keyword lists and matcher](../contracts/talkSafety.mjs) use case-insensitive substrings, normalize whitespace and ignore empty entries. High covers suicide, self-harm, harm myself, kill myself, end my life, hurt myself, suicidal and the newly covered desire-to-die phrase. The new phrase uses word boundaries and excludes common direct negations. Medium covers worthless, burden, give up, no point and hopeless. `HIGH_RISK_KEYWORDS` and `MEDIUM_RISK_KEYWORDS` each **replace** their respective defaults. An old override can still miss the reported phrase. Keyword rules can miss paraphrases and misclassify quotes or negations.
6. Support uses the Suggestions contract independently of delivery. Any risk match sets distress. An explicit overwhelmed feeling also shows support without independently qualifying for email. Flagged output is held before streaming or speech and checked before and after translation. The existing support component supplies the contacts. The flag persists in message metadata for history.
7. [Alert evaluation](../backend/src/utils/talkSafety.js) looks up the unique contact by Neon UUID. The global switch is enabled unless `ENABLE_EMERGENCY_ALERTS` is exactly `false`. The contact form defaults off and requires an explicit choice. [Dispatch](../backend/src/utils/emergencyEmail.js) locks the contact and consent in order and requires enabled notifications, the same recipient and the latest granted `emergency_alert_sharing` record. It creates a dispatch record and rechecks before attempts, including after Gmail authorization. Locks are released before network I/O. Each transaction can wait 10 seconds for a connection and run for 15 seconds. Changes after provider submission cannot recall mail.
8. Dispatch runs before the model reply. Provider acceptance is recorded separately from the safety audit. A successful chat response does not establish delivery. A failed chat after submission can already have sent mail. Avoid repeated live tests.

## Render diagnostics

Look for the following events after deploying the fix. No content, user identifiers, contact details or provider error bodies are needed.

| Event | Code or outcome |
| --- | --- |
| `emergency alert skipped` | `REQUEST_REJECTED` for pre-decision 4xx including 429. `PROCESSING_FAILED` for other finished requests that missed evaluation, including early SSE failures with HTTP 200. A disconnected client or terminated process may leave no finish event. |
| `emergency alert skipped` | `NO_RISK`, `BELOW_THRESHOLD`, `ALERTS_DISABLED` |
| `emergency alert skipped` | `CONTACT_LOOKUP_FAILED`, `CONTACT_MISSING`, `CONTACT_ADDRESS_MISSING`, `NOTIFY_DISABLED`, `CONTACT_CHANGED` |
| `emergency alert skipped` | `CONSENT_MISSING`, `CONSENT_WITHDRAWN`, `CONSENT_CHECK_FAILED`, `DISPATCH_FAILED` for initial guard or dispatch setup failure, `EMAIL_NOT_CONFIGURED` |
| `emergency alert delivery failed` | Check `EMAIL_AUTH_INVALID`, `EMAIL_AUTH_UNAVAILABLE`, `EMAIL_REJECTED`, `EMAIL_RATE_LIMITED`, `EMAIL_TIMEOUT`, `EMAIL_NETWORK_ERROR`, `EMAIL_DELIVERY_FAILED` or an allowlisted database code. |
| `emergency audit failed` | A safety or dispatch record could not be saved. Check database availability before assuming a send failed. |
| `emergency alert accepted` | Check the provider's delivery, suppression and bounce records, then recipient spam and filters. Acceptance does not confirm inbox arrival. |

Check `EMAIL_PROVIDER` first. Production defaults to Gmail using `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` and `GMAIL_SENDER`. Resend uses `RESEND_API_KEY` and `RESEND_FROM`. Check sender authorization and provider quotas. Look for `email configuration incomplete`, `gmail refresh token invalid` and `email provider check` at startup. The protected `GET /api/internal/email-health` requires the existing cron authorization, has a 15-second check timeout and permits 10 requests per 15 minutes. It checks OAuth refresh for Gmail and configuration presence for Resend. It never sends mail.

Both adapters allow up to three attempts with 250 and 500 ms backoff and 10-second network timeouts per call. Transient network failures, rate limits and server errors may retry. Gmail may refresh authorization on a 401. Resend reuses an idempotency key during retries. An ambiguous network timeout can still mean the provider accepted mail.

## Development verification and title cleanup

From `backend`, run `node scripts/run-dev-integration.mjs --alerts-only` for the isolated Firebase Auth Emulator, rollback-only Neon fixture and fake provider test.

Run `node scripts/rename-risk-titles.mjs` for aggregate dry-run counts. Only after review, `node scripts/rename-risk-titles.mjs --apply` allows changes on the pinned development database. Repeat the dry run to verify. The script checks the branch, endpoint and project and compares each original title again on write. It matches only same-owner user messages and known 40/50/60-character title formats, including stored translations and risk flags. No provenance column exists. A custom title identical to a generated one cannot be distinguished, and missing source messages cannot be reconstructed. The live archive separately guards the title it derives from the latest message. No production mode is provided.
