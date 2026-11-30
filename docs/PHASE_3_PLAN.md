# Phase 3 — Recommendation engine V1 (design)

**Status:** APPROVED 2026-11-29 with changes (see *Decisions* at the end). 3-1 implemented on `feature/3-recommendations`. Web only; Android is paused.
**Goal:** answer "What do I need right now?" with **up to 3 library activities**, each with a plain-language reason, and learn gently from activity feedback. Rule-based: no ML, no LLM.
**Rules version:** `rules-v1`. Every run stores it, so behaviour can be compared across versions.

Sources: `prisma/migrations/20261012181122_add_wellbeing_v2/migration.sql`, `prisma/schema.prisma`, `backend/src/wellbeing/*`, `content/catalog.json`. The development database was not queried during this design (this machine's DNS could not resolve it); the migrations above are what development has applied.

---

## 1. Inventory

### `recommendation_runs`

| Column              | Type           | Null | Default                                                 |
| ------------------- | -------------- | ---- | ------------------------------------------------------- |
| `id`              | text           | no   | `gen_random_uuid()::text` (PK)                        |
| `user_id`         | text           | no   | FK → `users.id` **ON DELETE CASCADE**          |
| `mood_checkin_id` | text           | yes  | FK → `mood_checkins.id` **ON DELETE SET NULL** |
| `rules_version`   | text           | no   | —                                                      |
| `context_code`    | text           | yes  | —                                                      |
| `created_at`      | timestamptz(6) | no   | `CURRENT_TIMESTAMP`                                   |

Index: `recommendation_runs_user_time_idx (user_id, created_at DESC)`.

### `recommendation_items`

| Column                    | Type           | Null | Notes                                                |
| ------------------------- | -------------- | ---- | ---------------------------------------------------- |
| `id`                    | text           | no   | PK                                                   |
| `recommendation_run_id` | text           | no   | FK → runs **ON DELETE CASCADE**               |
| `content_item_id`       | text           | no   | FK → `content_items` **ON DELETE RESTRICT** |
| `position`              | smallint       | no   | CHECK `position >= 1`                              |
| `score`                 | double         | yes  | CHECK `score IS NULL OR 0 <= score <= 1`           |
| `reason_code`           | text           | yes  | —                                                   |
| `selected_at`           | timestamptz(6) | yes  | —                                                   |

Unique: `(recommendation_run_id, position)` and `(recommendation_run_id, content_item_id)`.

### How the tables connect

- **Users:** user → runs → items, both cascading. Account deletion removes all recommendation data.
- **Mood check-ins:** a run may reference the check-in it used. Deleting the check-in sets the reference to NULL; the run survives.
- **Content:** items reference catalog content with RESTRICT, so content is **archived, never deleted** (already the rule in `docs/CONTENT.md`).
- **Activity sessions / feedback:** there is **no link** between a recommendation item and the activity session it started. Feedback hangs off sessions (`activity_feedback.activity_session_id`, unique), so feedback reaches a recommendation only through a session.

### Migration: one minimal, additive change (recommended)

A selection must link to the activity session it started, so that completion and "better" rates per rules version are exact, not inferred. Without it, linking would rely on "same user and content, session started within N minutes of `selected_at`", which is fragile.

```sql
-- 2026xxxx_recommendation_item_session (development first; production only with approval)
ALTER TABLE "recommendation_items" ADD COLUMN "activity_session_id" TEXT NULL;
ALTER TABLE "recommendation_items"
  ADD CONSTRAINT "recommendation_items_activity_session_id_fkey"
  FOREIGN KEY ("activity_session_id") REFERENCES "activity_sessions"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "recommendation_items_activity_session_id_key"
  ON "recommendation_items"("activity_session_id") WHERE "activity_session_id" IS NOT NULL;
```

It's nullable and additive (no backfill; the tables are empty), and a session can be linked to at most one recommendation. Everything else fits existing columns: `context_code` holds the in-the-moment context, `reason_code` holds up to two reason codes, and `score` holds the normalised score. **No-migration alternative:** see open decision D1.

---

## 2. Inputs

| Input                | Source                                        | Values                                                                                                              | Required                                  | Needs consent                                     |
| -------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------- |
| Feeling              | request                                       | one of the 10 mood labels: `calm, happy, sad, anxious, angry, tired, stressed, neutral, hopeful, overwhelmed`     | yes, **unless `distress = true`** | no                                                |
| Energy               | request                                       | `low`, `medium`, `high`                                                                                       | no                                        | no                                                |
| Time available       | request                                       | `5`, `10`, `20` minutes                                                                                       | no                                        | no                                                |
| Distress             | request                                       | `true` when the user picks "I'm finding it hard to cope"                                                          | no                                        | no                                                |
| Time of day          | server clock + timezone                       | `morning` 05–11, `afternoon` 12–16, `evening` 17–20, `late_evening` 21–23, `night` 00–04             | derived                                   | no                                                |
| Catalog              | DB                                            | published items with resolvable audio                                                                               | —                                        | no                                                |
| Latest mood check-in | `mood_checkins`                             | used only if ≤ 3 h old and no feeling was given (the API always requires a feeling, so V1 only **links** it) | —                                        | **yes**                                     |
| Preferences          | `user_preferences`                          | `activityTypes` (`audio, breathing, meditation, sleep`), `supportModes`, `timezone`                         | —                                        | **no** (D3: explicit settings, not history) |
| Recent sessions      | `activity_sessions`                         | last 7 days, for the repeat penalty                                                                                 | —                                        | **yes**                                     |
| Feedback             | `activity_feedback` via the user's sessions | last 90 days, decayed                                                                                               | —                                        | **yes**                                     |

**Timezone:** the preference `timezone` (IANA) is used when personalised. Otherwise, use the request's optional `timezone`, validated the same way as preferences and never stored; fall back to UTC (D5).

---

## 3. Consent rules (`personalized_recommendations`, notice `wellbeing-v1`)

The current consent is read on **every** request (latest-wins, the same as other consents). Withdrawing it takes effect on the next request.

### Without consent

- **Uses only:** the request (feeling, energy, time, distress), time of day, explicit preferences (activity types, timezone), and the catalog.
- **Never reads:** mood history, sessions or feedback. Explicit **preferences are used** (D3: they are settings the user chose, not history). The code path doesn't load those tables at all, and a unit test asserts no such query is made.
- **Stores (recommended, D2):** a minimal run for selection and completion metrics and the session link. No feeling, energy or distress is stored:
  - `context_code = "v1|tod=<bucket>|t=<5|10|20|none>|c=0"`
  - items with `content_item_id`, `position`, `score`, `reason_code`, and `selected_at` / `activity_session_id` once chosen
  - `mood_checkin_id = NULL`
  - **Retention: 30 days**, purged by the existing nightly job.
- **Reasons** are generated from the request at response time; the stored row never contains the feeling.

### With consent

- **Uses:** everything above, plus sessions from the **last 7 days** (repeat penalty), and feedback from the **last 90 days** (learning, 30-day half-life).
- **Stores:**
  - `context_code = "v1|tod=…|t=…|f=<feeling>|e=<energy|none>|c=1"`. Distress is never stored (D7).
  - `mood_checkin_id` when a check-in ≤ 3 h old exists.
  - **Retention: 180 days** (D4).
- **On withdrawal:** history stops being read immediately. Stored runs stay until their retention ends or the account is deleted, and they're visible in the data export. Optional: a "Clear suggestion history" control (`DELETE /api/me/recommendations`).

The data export (2C-6) already includes `recommendations` (runs plus items). It will add `activitySessionId`, and decode `context_code` into readable fields.

---

## 4. Scoring V1

### Components (each 0..1 unless noted)

**N: need match.** Each feeling maps to weighted need tags. N = the highest weight among the item's `needTags`.

| Feeling         | Need-tag weights                      |
| --------------- | ------------------------------------- |
| anxious         | anxiety 1.0, stress 0.6, relax 0.4    |
| stressed        | stress 1.0, relax 0.6, anxiety 0.4    |
| overwhelmed     | stress 1.0, anxiety 0.8, relax 0.6    |
| angry           | stress 1.0, relax 0.6                 |
| sad             | relax 0.8, mindfulness 0.6, sleep 0.3 |
| tired           | sleep 0.8, relax 0.6                  |
| calm            | mindfulness 1.0, focus 0.6            |
| happy / hopeful | mindfulness 0.8, focus 0.6            |
| neutral         | focus 0.6, mindfulness 0.6, relax 0.4 |

**T: type fit for time of day.**

| Type       | morning | afternoon | evening | late_evening | night |
| ---------- | ------- | --------- | ------- | ------------ | ----- |
| sleep      | 0.1     | 0.2       | 0.6     | 1.0          | 1.0   |
| breathing  | 1.0     | 0.8       | 0.8     | 0.8          | 0.8   |
| meditation | 1.0     | 0.8       | 0.8     | 0.6          | 0.5   |
| audio      | 0.6     | 0.6       | 0.6     | 0.6          | 0.6   |

Energy nudges T: `low` adds +0.1 for sleep and meditation; `high` adds +0.1 for breathing. T is capped at 1.

**D: duration fit**, with d the duration in minutes and t the time available:

- t not given: 1 if d ≤ 20, otherwise 0.7.
- t given: 1 if d ≤ t; 0.4 if d ≤ 2t; **ineligible** if d > 2t.

**P: preference match** (always, D3): 1 if the item's type is in `activityTypes`, 0.5 if no types are set, 0 otherwise.

**F: feedback history** (consent only, range −1..1). For each feedback in the last 90 days, the value v is `better` +1, `same` 0, `worse` −1; `skipped` is ignored. Each feedback is weighted by `w = 0.5^(age_days / 30)`.

- `F_item = Σ(w·v) / (Σw + 2)`. The +2 prior shrinks small samples towards 0, so F stays strictly between −1 and 1.
- `F_type` is the same formula over all items of the same type.
- `F = 0.7·F_item + 0.3·F_type`.

**R: repeat penalty** (consent only): 1.0 if the item was started in the last 24 h, 0.5 if 1–3 days ago, 0.2 if 3–7 days ago, 0 otherwise.

### Formula

- **With consent:** `S = 0.40·N + 0.20·T + 0.15·D + 0.10·P + 0.15·(F + 1)/2 − 0.25·R`
- **Without consent:** `S = 0.45·N + 0.25·T + 0.15·D + 0.15·P`. The history terms (F, R) are absent and the remaining weights are renormalised.
- **Stored score:** `clamp(S, 0, 1)`, rounded to 4 decimals.

### Selection

1. **Eligible items:** published, audio resolvable (`hasAudio`), **`durationSeconds >= 60`** (shorter items such as Gentle Chime stay in the Library but are never recommended), and not excluded by D. With `distress = true`, only `breathing` and `meditation` items are eligible.
2. **Primary pool:** eligible items with N > 0. If it has fewer than 3, fill from the remaining eligible items ranked by `0.6·T + 0.4·D`, with reason code `gentle_default`.
3. **Diversity:** pick greedily. Before each pick, subtract 0.15 from every candidate for **each** already-picked item of the same type. With ≥ 2 types available, the 3 picks therefore span at least 2 types unless one type dominates strongly.
4. **Tie-break:** higher S, then shorter duration, then the **daily rotation key** `sha256(userId + "|" + localDate + "|" + contentItemId)` ascending (localDate = YYYY-MM-DD in the resolved timezone). It is stable within a day and varies across days, and uses no history, so it applies with or without consent. The date is injected, so tests stay fully deterministic.
5. **0–2 eligible items:** return what exists, without padding or repeats. With **0**, respond `200` with `items: []` and `emptyReason: "NO_MATCHING_ACTIVITY"`; the UI points to the Library and to Chat.

### Worked example (current catalog, no consent) — golden test

User `golden-user`, feeling `anxious`, 10 minutes available, **2026-11-29 22:00 Asia/Kolkata** (`late_evening`), no preferences set (P = 0.5 for every item). Formula without consent: `S = 0.45·N + 0.25·T + 0.15·D + 0.15·P`.

| Item | Type, tags, length | N | T | D | P | S |
|---|---|---|---|---|---|---|
| 4-7-8 Breathing | breathing; anxiety, stress; 5 min | 1.0 | 0.8 | 1 | 0.5 | **0.875** |
| Box Breathing | breathing; stress, focus; 5 min | 0.6 | 0.8 | 1 | 0.5 | 0.695 |
| Brown Noise | sleep; sleep, relax; 10 min | 0.4 | 1.0 | 1 | 0.5 | 0.655 |
| Soft Rain | sleep; sleep, relax; 10 min | 0.4 | 1.0 | 1 | 0.5 | 0.655 |
| Pink Noise | sleep; sleep, focus; 10 min | 0 | — | — | — | fill only |
| Gentle Chime | meditation; 15 s | — | — | — | — | **never** (< 60 s) |

How the picks fall out:
1. First pick: **4-7-8 Breathing** (0.875).
2. Second pick: Box Breathing drops to 0.695 − 0.15 = 0.545 (a breathing item is already picked). Brown Noise and Soft Rain tie at 0.655 with the same duration, so the **daily rotation key** decides. For this user on 2026-11-29 it favours **Soft Rain**; on 2026-11-30 it favours Brown Noise.
3. Third pick: Box Breathing (0.545) beats the other sleep track (0.655 − 0.15 = 0.505).

Result: **4-7-8 Breathing, Soft Rain, Box Breathing**. Each reason reads "Because you said you feel anxious and it's late evening". This is `tests/recommendations.unit.test.js` → *golden*.

**Matched items are never displaced by unmatched ones.** The diversity penalty only reorders within the pool of need-matched items, and fill items are used only when fewer than 3 match. For example, "tired" at midnight matches only the three sleep tracks, so all three are sleep.

---

## 5. Reasons

Each item stores up to two codes in `reason_code` (for example `feeling_match+time_of_day`). The text is composed at response time from the request, so stored rows never contain the feeling.

| Code                     | Example text                                                                   |
| ------------------------ | ------------------------------------------------------------------------------ |
| `feeling_match`        | "Because you said you feel anxious"                                            |
| `time_of_day`          | "and it's late evening" / "a good fit for the morning"                         |
| `fits_time`            | "fits in the 10 minutes you have"                                              |
| `preference`           | "matches the activities you prefer"                                            |
| `helped_before`        | "you said this helped last time" (only when F_item ≥ 0.3 from ≥ 2 feedbacks) |
| `gentle_default`       | "a gentle option for any moment"                                               |
| `grounding` (distress) | "a short, steady breathing guide"                                              |

Rules:

- The **two strongest** contributing components are shown. Negative history is never surfaced as a reason ("you didn't like this" is not shown).
- **No medical or outcome claims.** Never "reduces anxiety", "treats", "cures", "fixes", "will help you sleep". A unit test checks every reason string against a banned-word list.

---

## 6. Safety

**Distress triggers:** the feeling `overwhelmed`, or the explicit chip **"I'm finding it hard to cope"** (`distress: true`).

**Response:**

- `support` is non-null, and the UI renders it **above** the suggestions, every time.
- Suggestions are restricted to short breathing and meditation activities, with gentle reasons (`grounding`).

**Wording: PENDING SAFETY REVIEW** (D6: reviewed before launch, not before build). The source of truth is `backend/src/recommendations/reasons.js` → `SUPPORT_BLOCK` (`reviewStatus: "PENDING_SAFETY_REVIEW"`):
> **You don't have to go through this alone.**
> It sounds like things feel like a lot right now. If you're in India, you can call **Tele-MANAS on 14416** (or 1-800-891-4416) to talk to a trained counsellor. If you or someone else is in immediate danger, please call **112**.
> It can also help to reach out to someone you trust and let them know how you are feeling.
> If it helps, here are a few gentle things you could try while you reach out.

The support block **never points to the AI chat**.

Wording rules:

- Never "fix", "calm down", "just", "cheer up" or "you should".
- No diagnosis, and no promise that an activity will help.
- The support block is never collapsible, never hidden behind a click, and never replaced by suggestions.

The numbers match those already shipped in `frontend/app/privacy/page.tsx` and `backend/src/utils/emergencyEmail.js`.

**Logging and storage:**

- Distress is never logged, never stored in `context_code`, and never sent to analytics.
- It does **not** trigger emergency-contact alerts. That remains the separate, consented 2C flow (D8).

---

## 7. API contract

Same envelope and conventions as 2C:

- **Errors:** `400 INVALID_REQUEST`, `401`, `404 NOT_FOUND` (absent or another user's), `409 CONFLICT`, `429 RATE_LIMITED` with `Retry-After`, `503 SERVICE_UNAVAILABLE` with `Retry-After`.
- **Ownership:** every query filters on `user_id`; items are reached through their run.
- **Requests:** exact-key bodies (unknown keys get 400 on these new endpoints) and `Cache-Control: no-store`.

### `POST /api/me/recommendations`

Body: `{ "feeling"?: "anxious", "energy"?: "low|medium|high", "minutes"?: 5|10|20, "distress"?: boolean, "timezone"?: "Asia/Kolkata" }`. **`feeling` is required unless `distress` is true.** `support` is returned whenever `distress = true` or `feeling = "overwhelmed"`.

`201`:

```json
{ "data": {
  "runId": "…", "rulesVersion": "rules-v1", "personalized": false,
  "support": null,
  "items": [ { "position": 1, "contentItemId": "…", "title": "4-7-8 Breathing", "type": "breathing",
              "durationSeconds": 304, "imageUrl": "https://…", "hasAudio": true,
              "reasonCodes": ["feeling_match","time_of_day"],
              "reason": "Because you said you feel anxious and it's late evening" } ],
  "emptyReason": null } }
```

`support`, when present, is `{ "title", "body", "contacts": [{ "label": "Tele-MANAS", "tel": "14416" }, { "label": "Emergency", "tel": "112" }] }`. The score is **not** returned.

Limits: 5 per minute and 30 per hour per user, plus the per-IP limiter.

### `GET /api/me/recommendations?limit=1..20&cursor=…`

Returns the user's recent runs, newest first, with a signed keyset cursor (the 2C pattern). Each run includes its items, `selectedPosition` and `activitySessionId`. Feeling and energy are returned **only** for consented runs (decoded from `context_code`). Limit: 30 per minute.

### `DELETE /api/me/recommendations` — "Clear suggestion history"
Deletes all of the caller's runs; items cascade. **Activity sessions and feedback remain.** Returns `204` with no body (a body gets `400`). Only the caller's own rows are touched. Limit: 5 per hour. The data export reflects it immediately: `recommendations` becomes empty.

### `POST /api/me/recommendations/:runId/selection`

Body: `{ "position": 1..3 }`. In **one transaction**, it creates the activity session (the same rules as `POST /api/me/activity-sessions`: published content only), sets `selected_at`, and stores `activity_session_id`.

Responses:

- `201 { data: { session } }`.
- `200` on a repeat with the same position: returns the same session if it is still `started`.
- `409` if another position was already selected for this run, or the run is older than 24 h.
- `404` if the run is absent or belongs to someone else.

Limit: 30 per minute. The website then plays through the existing player and posts feedback to the existing endpoint.

### Privacy logging

Events are allowlisted, the same as today:

- `recommendation run created` (`rulesVersion`, `itemCount`, `personalized`)
- `recommendation selected` (`rulesVersion`, `position`)

No feeling, energy, distress, content titles or user id are logged.

### Deletion and export

- **Account deletion:** cascades user → runs → items.
- **Session deletion:** sets the item link to NULL.
- **Content:** stays (RESTRICT, archive-only).
- **Export:** adds `activitySessionId`, and decoded context for consented runs only.
- **Integration tests:** cascade and export coverage.

---

## 8. Learning loop

Feedback (`better` / `same` / `worse` / `skipped`) on a session feeds **F**, which is used only with consent.

- **Bounded:** F is strictly between −1 and 1, so the term `0.15·(F+1)/2` moves S by at most **±0.075**. Feedback can reorder close candidates but never overrides the need match or safety restrictions.
- **Explainable:** `helped_before` is shown only for clearly positive history. A negative history only demotes an item; it is never excluded, so the user can still find it in the Library.
- **Decays:** 30-day half-life inside a 90-day window, with a +2 prior that keeps one-off feedback modest.
- **Generalises gently:** the 30% type-level share lets "breathing helps me" lift other breathing items.
- **Versioned:** any change to weights or tables creates a new `rules_version` (for example `rules-v1.1`). Old runs keep their version for comparison.

---

## 9. Metrics (privacy-safe aggregates)

Metrics are computed by an internal, read-only script, or a `CRON_SECRET` endpoint that returns aggregates only. Grouping is by `rules_version` and ISO week.

- **Selection rate:** runs with a selected item ÷ runs.
- **Completion rate:** linked sessions with `status = 'completed'` ÷ linked sessions.
- **"Better" rate:** `better` ÷ (`better` + `same` + `worse`) among linked sessions with feedback.

```sql
SELECT r.rules_version, date_trunc('week', r.created_at) AS week,
       count(DISTINCT r.user_id) AS users, count(DISTINCT r.id) AS runs,
       count(DISTINCT r.id) FILTER (WHERE i.selected_at IS NOT NULL) AS runs_selected,
       count(*) FILTER (WHERE s.status = 'completed') AS completed,
       count(*) FILTER (WHERE f.helpfulness = 'better') AS better,
       count(*) FILTER (WHERE f.helpfulness IN ('better','same','worse')) AS rated
FROM recommendation_runs r
JOIN recommendation_items i ON i.recommendation_run_id = r.id
LEFT JOIN activity_sessions s ON s.id = i.activity_session_id
LEFT JOIN activity_feedback f ON f.activity_session_id = s.id
GROUP BY 1, 2
HAVING count(DISTINCT r.user_id) >= 10;   -- suppress small groups
```

Only counts and rates leave the database: no user ids, content per user, feelings or timestamps finer than a week. Groups with fewer than 10 distinct users are suppressed. Runs without consent are included, since they hold no feeling.

---

## 10. Website UI outline

- **Home, "Right now" card:**
  - "How are you feeling right now?" with 10 mood chips plus **"I'm finding it hard to cope"**.
  - Optional *Energy* (Low / Medium / High) and *Time* (5 / 10 / 20 min).
  - A **Show suggestions** button.
- **Suggestions screen:**
  - The support block on top whenever distress applies.
  - Up to 3 cards: artwork, title, duration and reason, each with **Start**.
  - A line: "Based only on what you just shared. Turn on personalised suggestions in Settings to include your history." (shown when not personalised).
- **Start:** calls `selection`, then the existing player (shared with Library; the loop toggle applies to sleep items), then the existing feedback prompt.
- **Empty state:** "We couldn't find a matching activity right now." Links: *Browse the library*, *Talk it through in chat*.
- **Error states:**
  - Offline: "Not sent yet. Check your connection."
  - 503: "Service waking up, retrying…" (one safe retry for GET only)
  - 429: "You've asked for suggestions a lot just now. Please try again in a minute."
  - Playback errors: the explicit messages from the Library start fix.

**Dependency:** the player should be extracted into a shared `ActivityPlayer` component as part of the pending `fix/library-start` work.

---

## 11. Test plan and delivery

**Unit tests (no database)**

- Scoring tables, and the worked example as a golden test.
- Determinism: identical output across repeated runs.
- Tie-break order, and each diversity rule.
- 0, 1 and 2 eligible items; duration exclusion.
- Consent: without it, no history queries are made, and the weights are renormalised.
- Distress: the type restriction, and `support` present.
- Reason composition, plus the banned-word list.
- The `context_code` encoder and decoder never put the feeling into a non-consented run.

**API tests**

- Validation with exact keys; ownership (404 across users).
- Rate limits.
- Selection: idempotent repeat, `409` for a different position or an expired run, transactional session creation.
- Logging allowlist: no feeling or distress in logs.

**Development integration**

- Account-deletion cascade, session `SET NULL`, the content RESTRICT rule.
- Export coverage.
- Consent withdrawal stops history being read on the next request.
- The 30-day and 180-day retention purge.
- Synthetic users only, cleaned up with the scoped counts.

**Frontend**

- The card and chips; the support block renders above the suggestions.
- Empty, offline, 429 and 503 states; the start → player → feedback flow.

**Copy:** the safety and reason text is snapshot-tested after review.

### Delivery

| Phase         | Scope                                                                                                                           | Estimate  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **3-1** (implemented 2026-11-29) | Migration (development first), scoring engine plus reasons, `POST` / `GET` / `selection`, consent gating, logging, export | done (pending review) |
| **3-2** | Website: "Right now" card, suggestions screen, support block, shared player integration, empty and error states                 | 3 days    |
| **3-3** | Learning loop (F, R, `helped_before`), retention purge, aggregate metrics script, `rules-v1` review                         | 2–3 days |

Total about 8–10 engineering days, excluding the review of the safety wording and the production migration approval. Each phase stops for review.

---

## Decisions (approved 2026-11-29)

| # | Decision |
|---|---|
| D1 | **Yes**: `recommendation_items.activity_session_id` (nullable FK, ON DELETE SET NULL, partial unique index). Applied to **development** on 2026-11-29 via `backend/scripts/dev-migrate.mjs`; production only with separate approval |
| D2 | **Yes**: store minimal runs without consent (no feeling, energy or distress); **30-day** retention |
| D3 | **Allow** explicit preferences (activity types, timezone) **without** consent: they are settings, not history. The consent notice now says it covers history ("mood check-ins, the activities you do and the feedback you give") |
| D4 | **180 days** for consented runs; feedback window 90 days |
| D5 | Timezone: preference timezone if a preference row exists; otherwise the request `timezone` (not stored); otherwise UTC |
| D6 | Safety wording is reviewed **before launch**, not before build. The text is marked `PENDING_SAFETY_REVIEW` |
| D7 | Distress inputs: `overwhelmed` or `distress: true`; `feeling` is optional when `distress` is true; never stored or logged |
| D8 | **No**: distress does not notify the emergency contact |
| D9 | **No**: scores are not returned to the client |
| D10 | Sleep items during the day are allowed with a low T |
| C2 | Items with `durationSeconds < 60` are **never recommended** (they remain in the Library) |
| C3 | Tie-break: shorter duration, then daily rotation key `sha256(userId|localDate|contentItemId)`; the date is injected for tests |
| C4 | `DELETE /api/me/recommendations` added |
| C5 | Support wording adds "someone you trust" and never points to the AI chat |

### Still open
- **Consent notice version.** The notice text changed (now naming history explicitly), but `NOTICE_VERSIONS.personalized_recommendations` stays `wellbeing-v1`. Bumping it to `wellbeing-v2` would invalidate existing grants and require re-consent. Recommendation: bump **before launch**, together with the safety review, since the feature has no production users yet.
