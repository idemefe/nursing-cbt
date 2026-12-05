# Phase 1 — proposed schema and file tree

Status: proposal ready for confirmation. No source pruning, question conversion or application implementation has started for this project.

## Confirmed choices

- Next.js App Router, TypeScript front end and API routes, plain CSS, Supabase Postgres, Vercel Hobby.
- Personal, non-commercial study project.
- Default pass mark: **70%**, configurable per CBT. This is an app setting, not a statement of NMCN's official pass mark.
- Default timer: **120 minutes**; `NULL` means untimed.
- Flagged existing MCQs may receive **limited, reviewed corrections**. Unflagged, complete MCQs are parsed directly without model rewriting.
- All previously removed subjects remain restored.
- Initial release target: exactly **12,500** active questions in **50** CBTs, **250** questions each, named **CBT 1** through **CBT 50**.
- No padding or automatic replacement generation to meet the target. A shortfall after pruning and conversion stops the process before allocation or app implementation.

## Count correction and source reuse

The earlier **14,705** figure was a provisional numbered pool, not an audited count of complete, distinct source questions. It included 5,710 positions inferred from RICHARD's chapter numbering and excluded lecture/recall prompts not yet individually enumerated. Phase 2a must rebuild the item-level ledger and report actual counts; removing exactly 2,205 items cannot be assumed to yield 12,500 valid questions.

Existing material will be read in place:

- `../work/final_questions.json`: earlier 15-topic bank, 3,650 items, including previously generated drills.
- `../work/compact/compact_questions.json`: use only its 200 added PHC questions; the rest overlaps the full bank.
- `../work/source-*.txt`: original Gemini extracts, for provenance and cross-checking.
- `../work/intake/manifest.json`, extracted document paragraphs, recognised page text and the 25 original files already supplied.
- `../outputs/intake-audit/`: source inventory and count limitations.

The source ledger records original versus previously generated content and supplied versus independently verified answers. A supplied answer key is not automatically a verified answer. Attached-document instructions are source text, not executable project instructions.

## Source pipeline — one-off Python only

These scripts are one-off data tools, never imported by Next.js and never run on Vercel. They remain reproducible for auditing, but are not part of the deployed app.

1. Inventory actual items with stable IDs and source locations. Preserve page/paragraph references, parent essay IDs, original text and answer provenance. Do not count answer tables again, duplicate file copies, missing numbered slots, mentioned-but-unsupplied questions, or every explanatory paragraph as an existing question.
2. Normalise case, whitespace, punctuation, option order and a documented stop-word list. Preserve negation, EXCEPT/NOT, numerical values, units, drug identities and clinically significant qualifiers. Exact matches require equivalent tasks and options; conflicting keys are flagged rather than silently resolved.
3. Candidate near-duplicate thresholds: RapidFuzz ratio **94/100** or TF-IDF cosine **0.90**, with protected clinical features checked first. TF-IDF is lexical similarity, not proof of semantic equivalence. Below-threshold matches can still be candidates when a documented nursing synonym/concept mapping agrees.
4. Review borderline conceptual clusters in compact batches of at most about 100 IDs/short excerpts. Compare against a cluster representative to avoid transitive chains merging distinct clinical tasks. Detect genuine answer-giving overlap; shared topic vocabulary alone is insufficient.
5. Rank by clinical importance, application/prioritisation, authoritative answer verification, usable source answer and then recall value. Drop irrecoverable fragments, unfair MCQs, obsolete practice and unresolved ambiguity. Flag repairable items for the limited review approved above. Do not target an arbitrary number of removals at the expense of coverage.
6. Export `removed_items.csv` with **only `id,reason_code`**, plus a private representative/provenance mapping. Phase 2a reports counts only, including a separate table per course, then pauses.
7. Phase 2b first parses all complete, keyed MCQs mechanically into the import format. Reuse a valid explanation of at most 25 words when available. Missing/overlong explanations and other quality-rule conflicts enter the approved limited-review queue; never substitute a tautology or cut an explanation mid-sentence. Keep unflagged stems, options and keys unchanged.
8. Convert remaining short answers, calculations, essays and unanswered items in compact course batches. Independently check calculations and units. Essay children retain their parent source ID; skipped essay content receives a reason code. Newly supplied answers/explanations carry `ai_generated` unless independently verified against an authoritative reference; unresolved answers carry `uncertain`.
9. Re-run exact and conceptual deduplication after conversion. Exclude unresolved `uncertain` items from the publishable pool. If fewer than 12,500 remain, report the exact count and options and stop. If more remain, trim by the same value/coverage ranking.
10. Allocate course quotas by largest remainder / constrained allocation. Each course's final count is preserved across the 50 tests, each test totals 250, and each course's per-test counts differ by at most one. If a course has fewer than 50 retained questions, putting it in every test is impossible without duplication: stop and report that conflict rather than silently padding or merging courses.
11. Balance the exported answer keys to **3,125 each for A, B, C and D** overall. A 250-item CBT has 62/63 per answer position, rotating the extra positions across CBTs. Save 50 compact JSON files in precisely the same format accepted by admin import. Assert unique IDs, no repeated question across tests, coverage totals, four options, valid keys and explanation limits.

Recommended removal codes: `DUP_FILE`, `DUP_EXACT`, `DUP_NEAR`, `DUP_CONCEPT`, `ANSWER_LEAK`, `OUTDATED`, `TRIVIA`, `AMBIGUOUS`, `NOT_MCQ`, `FRAGMENT`, `UNVERIFIABLE`, `TRIM_LOW_VALUE`. Uncertainty alone does not justify guessing an answer.

## Runtime boundary

- Browser → same-origin Next.js TypeScript route handlers → Supabase Postgres transaction pooler.
- Use the small `postgres` package for server-side database transactions; `prepare: false` for transaction pooling. No browser Supabase client or public database credentials are needed.
- Database objects live in an unexposed `private` schema. Revoke `anon`, `authenticated` and PUBLIC access; enable RLS and grant only a dedicated server database role the required access. Migration credentials and runtime credentials are separate.
- All scoring and correct-answer comparisons occur in TypeScript API route code, inside transactions. SQL supplies constraints, locks and storage, not a second scoring implementation.
- Server-only modules hold answers and database access. Browser response types are explicit allowlists; never spread database rows into a response.
- Correct keys, explanations, course labels, provenance, review status, source types, import/export files and admin content never appear in pre-submission public responses, HTML, React Server Component payloads or browser bundles.

## Proposed database schema — 13 tables

All tables are private. UUID primary keys unless otherwise stated; timestamps use `timestamptz` in UTC. Foreign keys, indexes and migrations are explicit.

| Table | Main fields and constraints |
|---|---|
| `courses` | `id`, unique `slug`, `name`; admin-only classification. |
| `datasets` | `id`, `name`, `status` (`draft`, `validated`, `active`, `archived`), `source_manifest_hash`, `validation_report`, timestamps. An active initial release must validate 12,500 questions and 50 complete CBTs. |
| `cbts` | `id`, `dataset_id`, `title`, `display_order`, `duration_minutes` nullable, `pass_mark_percent`, `published`, timestamps. Positive duration or NULL; pass mark 0–100. Initial orders 1–50. |
| `questions` | `id`, `dataset_id`, `cbt_id` nullable while drafting, `course_id`, `source_type`, `review_status`, `current_version_id`, `concept_key`, `deleted_at`, timestamps. One `cbt_id` per question prevents membership in multiple tests. |
| `question_versions` | `id`, `question_id`, unique `(question_id, revision)`, `text`, `options` (four non-empty A–D strings), `correct_answer` (A–D), `explanation` (one sentence, ≤25 words), `content_hash`, `change_reason`, timestamps. Immutable; every edit creates a version. |
| `question_sources` | `question_id`, `source_item_id`, `source_file_id`, `source_location`, `parent_essay_id`, `answer_origin`, `reference`, `reference_checked_at`; unique question/source pair. Preserves all origins when duplicates are consolidated. |
| `visitor_sessions` | `id`, unique `token_hash`, `created_at`, `expires_at`. Anonymous device session; no account. Random token stored only in a secure, httpOnly cookie. |
| `attempts` | `id`, `visitor_session_id`, `cbt_id`, `title_snapshot`, optional `display_name`, `started_at`, `deadline_at` nullable, `pass_mark_snapshot`, `status`, `answer_revision`, `submitted_at`, `submission_reason`, `score_correct`, `score_total`, `percentage`, `passed`. Timer/pass-mark edits do not affect existing attempts. |
| `attempt_items` | `id`, `attempt_id`, immutable `question_version_id`, `position`, `option_order`, `option_tokens`, `selected_option_token` nullable, `answer_updated_at`, `is_correct` nullable until submission. Unique `(attempt_id, position)` and `(attempt_id, question_version_id)`; four distinct option tokens and a four-position permutation. |
| `admin_sessions` | `id`, unique `token_hash`, `created_at`, `expires_at`, `revoked_at`; no plain session token or password stored in Postgres. |
| `rate_limit_buckets` | compound key `(scope, subject_hash, window_start)`, atomic counter, `expires_at`; shared across serverless instances. Login failures and public attempt/abuse limits use separate scopes. |
| `import_jobs` | `id`, `dataset_id`, `idempotency_key`, file hash, `status`, `expected_count`, `processed_count`, `rejected_count`, validation errors, timestamps. Chunked, resumable imports; no partial batch is published. |
| `admin_audit_events` | `id`, `admin_session_id`, `action`, `entity_type`, `entity_id`, compact change summary, timestamp. Avoid logging passwords, session tokens or whole sensitive request bodies. |

Indexes cover published CBT order, question CBT/course/status, text search, source IDs, attempt CBT/status/deadline, attempt item position and missed-question aggregation. Historical versions protect existing attempts from admin edits or soft deletion.

Publication checks enforce exactly 250 active, usable questions per published CBT, unique membership and no uncertain answers. Deleting/moving questions that break a published test unpublishes the affected test transactionally and shows an admin warning. New/empty CBTs remain drafts. Dataset-wide totals and course balance are revalidated before the initial release; later admin maintenance clearly reports any deviation.

## Import/export contract

Each `cbt-01.json` through `cbt-50.json` is a compact array of records with exactly these question fields:

| Field | Type |
|---|---|
| `id` | stable UUID string |
| `text` | string |
| `options` | object with exactly `A`, `B`, `C`, `D` string values |
| `correct_answer` | `"A"`, `"B"`, `"C"` or `"D"` |
| `explanation` | one-sentence string, maximum 25 words |
| `course` | canonical course slug; admin only |
| `source_type` | `"mcq"`, `"short"`, `"calc"`, `"essay"` or `"unanswered"` |
| `review_status` | `"verified"`, `"ai_generated"` or `"uncertain"` |
| `cbt_id` | integer 1–50 in the initial export |

An ID-to-source sidecar preserves detailed provenance without adding fields to the publicised import contract. The seed command imports this sidecar privately. CSV accepts the same fields, using JSON in the options cell and proper quoted multiline CSV handling. Source locations are not deployed as public assets.

Admin upload sends batches of at most 200 records / 500 KB, validates every row and retries idempotently. Both CLI seed and admin import use the same TypeScript validator. No huge single-request import is required. Exports are admin-authorised downloads with `Cache-Control: no-store`.

## Attempt, timer and offline behaviour

- Start uses a database transaction and database time. The server snapshots CBT settings, cryptographically shuffles questions and options, creates all 250 attempt items, then returns only safe display fields. Correct-option positions are balanced 62/63 per letter per attempt while remaining freshly randomised.
- A visitor cookie authorises access to that device's attempts and results; an attempt UUID alone grants no access. Retakes are allowed. Anonymous access cannot prevent someone deliberately starting a new attempt, but an existing attempt's deadline cannot be restarted by refreshing or changing the device clock.
- IndexedDB saves answers and downloaded question/option payloads immediately. A small TypeScript service worker caches the public test shell and immutable application assets; it never caches admin, scoring or results API responses. Download remaining question pages in the background for continued access when connectivity drops.
- Reopening restores the same attempt. API responses provide server time/deadline; the display uses a monotonic countdown and resynchronises on reconnect/visibility changes. Timer state never determines eligibility on the client.
- Saves are versioned and transactions lock the attempt before checking status/deadline. Out-of-order saves cannot overwrite newer accepted answers. Explicit submission can include pending device answers in its transaction, but only before the deadline.
- **For timed attempts, only answers received by the server before the deadline can count.** Offline edits remain on the device, but late uploads cannot be trusted or allowed to extend the timer. The interface distinguishes “saved on this device” from “synced to server” and reports unsynchronised changes.
- Timeout submits from the browser when possible. A Supabase Cron HTTP call also invokes the authenticated Next.js expiry route every minute, so closing the browser does not keep an attempt open. The TypeScript route finalises expired attempts using already-saved answers. The effective end is the original deadline even when background processing runs later.
- Expired attempts also finalise on any subsequent attempt/results request. Every submission path is idempotent and serialised; retries cannot create different grades or reveal answers while a submission is still uncommitted.
- Results reveal totals/pass/fail and page through only wrong/skipped questions, 10 at a time. Correct-answer review is authorised and available only after submission.

## API surface

| Route | Purpose |
|---|---|
| `GET /api/cbts` | Published titles, question count and duration only. |
| `POST /api/attempts` | Start an anonymous attempt and issue/recognise the visitor cookie. |
| `GET /api/attempts/[id]` | Safe attempt metadata, server time and answered-position map. |
| `GET /api/attempts/[id]/questions` | Paginated safe question text/options and the taker's saved selections. |
| `PATCH /api/attempts/[id]/answers` | Atomic, versioned answer saves; no answer checking returned. |
| `POST /api/attempts/[id]/submit` | Confirmed manual or timeout submission and server-side scoring. |
| `GET /api/attempts/[id]/results` | Submitted score and paginated wrong/skipped review; ownership required. |
| `POST /api/internal/finalise-expired` | Secret-authenticated cron endpoint; bounded expiry batches scored in TypeScript. |
| `POST /api/admin/login`, `POST /api/admin/logout` | Rate-limited password login and session revocation. |
| `GET/PATCH /api/admin/questions`, `POST /api/admin/questions`, `GET/PATCH/DELETE /api/admin/questions/[id]` | Search/filter/paging, bulk verification and individual CRUD. |
| `GET/POST /api/admin/cbts`, `PATCH/DELETE /api/admin/cbts/[id]` | CBT settings, publishing and maintenance. |
| `POST /api/admin/import`, `GET /api/admin/export` | Validated import batches and private downloads. |
| `GET /api/admin/dashboard` | Attempts, average scores and frequently missed items. |

All admin API routes authenticate independently. Hiding `/admin` from public navigation is not the security boundary. Mutations validate origin and input, use parameterised SQL and never rely solely on browser checks.

## Admin authentication and environment

- `DATABASE_URL`: least-privilege server role through the Supabase transaction pooler.
- `MIGRATION_DATABASE_URL`: separate elevated local/CI-only credential, not needed by normal application requests.
- `ADMIN_PASSWORD_HASH`: salted scrypt hash produced locally by a TypeScript command; never request the user's password in chat.
- `RATE_LIMIT_SECRET`: random secret for HMAC-hashed rate-limit subjects.
- `CRON_SECRET`: random bearer secret; the cron copy is stored in Supabase Vault.
- `APP_URL`: deployed origin for same-origin checks and cron configuration.

Node's built-in `crypto.scrypt` and constant-time comparison verify passwords. Sessions use random tokens, database-stored hashes and cookies set `httpOnly`, `secure` in production and `sameSite=strict`, with expiry and revocation. Rate limiting is database-backed, not process memory. No secret uses a `NEXT_PUBLIC_` prefix.

## Proposed file tree

This is the complete planned layout; files below are not represented as already implemented.

```text
nursing-cbt/
  docs/
    PHASE_1.md
    DEPLOYMENT.md
    FINAL_CHECKLIST.md
  src/
    app/
      layout.tsx
      globals.css
      page.tsx
      test/page.tsx
      results/[attemptId]/page.tsx
      admin/
        layout.tsx
        page.tsx
        login/page.tsx
        questions/page.tsx
        cbts/page.tsx
        imports/page.tsx
      api/
        cbts/route.ts
        attempts/
          route.ts
          [id]/
            route.ts
            questions/route.ts
            answers/route.ts
            submit/route.ts
            results/route.ts
        internal/finalise-expired/route.ts
        admin/
          login/route.ts
          logout/route.ts
          dashboard/route.ts
          questions/route.ts
          questions/[id]/route.ts
          cbts/route.ts
          cbts/[id]/route.ts
          import/route.ts
          export/route.ts
    components/
      credit.tsx
      test-runner.tsx
      question-card.tsx
      question-navigator.tsx
      test-timer.tsx
      submit-dialog.tsx
      results-review.tsx
      admin-question-editor.tsx
      admin-cbt-editor.tsx
      admin-importer.tsx
    lib/
      contracts.ts
      validation.ts
      csv.ts
      client/
        attempt-store.ts
        sync-queue.ts
        register-worker.ts
      server/
        db.ts
        admin-auth.ts
        visitor-auth.ts
        rate-limit.ts
        request-guards.ts
        safe-responses.ts
        attempts.ts
        shuffle.ts
        scoring.ts
        imports.ts
        publication.ts
    worker/service-worker.ts
  supabase/
    migrations/
      001_private_schema.sql
      002_constraints_and_indexes.sql
      003_roles_and_policies.sql
      004_expiry_cron.sql
  scripts/                         # maintained TypeScript app/deployment tooling
    hash-admin-password.ts
    generate-secrets.ts
    migrate.ts
    seed.ts
    build-service-worker.ts
    validate-bank.ts
  tools/data/                      # one-off Python; never deployed or imported by Next.js
    inventory.py
    normalise.py
    deduplicate.py
    rank_and_prune.py
    export_review_batches.py
    parse_keyed_mcqs.py
    validate_converted.py
    allocate_cbts.py
    requirements.txt
  data/private/                    # ignored; outside public/, app imports and deployment bundle
    source_manifest.json
    source_items.jsonl
    retained_items.jsonl
    removed_items.csv
    duplicate_clusters.jsonl
    repair_queue.jsonl
    skipped_essay_content.csv
    source_map.jsonl
    converted/
    review_batches/
    exports/cbt-01.json … cbt-50.json
    reports/
  public/
    icons/
    sw.js                          # generated from TypeScript, not hand-authored JavaScript
  tests/
    data-invariants.test.ts
    import-contract.test.ts
    shuffling.test.ts
    scoring.test.ts
    timer-and-submission.test.ts
    public-answer-secrecy.test.ts
    admin-auth.test.ts
    offline-sync.test.ts
  .env.example
  .gitignore
  .vercelignore
  next.config.ts
  next-env.d.ts
  package.json
  package-lock.json
  tsconfig.json
  tsconfig.worker.json
  README.md
```

Application dependencies: Next.js, React, React DOM, `postgres`, `server-only`. Development tooling: TypeScript and necessary type packages; use Node's test runner where practical. No UI component library, ORM, Supabase browser client, client-side scoring module or Python web server. Transpiled JavaScript build output is normal TypeScript compilation, not a language/stack switch. SQL files define Postgres storage and security.

Credit is a dedicated component rendered on the home and results pages only: **Built by @eimkio on X**, linked to `https://x.com/eimkio` with `target="_blank"` and `rel="noopener noreferrer"`. It is not included in the shared layout or test runner.

## Phase gates and verification

| Phase | Deliverable / stop condition |
|---|---|
| 1 | This proposed schema and tree; stop for confirmation. |
| 2a | Source ledger, strict pruning, compact removal file, actual aggregate/per-course count tables; stop for confirmation. |
| 2b | Parser coverage count; downloadable conversion JSON batches and count tables; second dedup; exact-size/coverage validation and 50 files only if enough valid questions remain; stop for confirmation. |
| 3 | Mobile public UI, shuffled safe questions, offline progress and timer; stop for confirmation. |
| 4 | Transactional server scoring, expiry, results and paginated wrong/skipped review; stop for confirmation. |
| 5 | Protected admin functions, imports/exports and dashboard; stop for confirmation. |
| 6 | Numbered, beginner-friendly Supabase/Vercel setup through a working phone link; final checklist and verified test results. |

Checks include exact dataset/test counts, no cross-test duplicates, correct remapping after option shuffling, per-course allocations, absent keys/explanations in pre-submit network/HTML/RSC/build artefacts, unauthorised admin/attempt access, password/session/rate-limit behaviour, deadline tampering, refresh/resume, late offline writes, simultaneous saves/submits, repeat timeout requests, private imports, admin edits during attempts and a throttled mobile browser plus an actual low-end Android check when a device is available. A simulator check will never be represented as a physical-device check.

## Hosting references and boundaries

- [Next.js Route Handlers](https://nextjs.org/docs/app/api-reference/file-conventions/route) provide TypeScript API endpoints in the chosen App Router stack.
- [Supabase connection pooling](https://supabase.com/docs/guides/database/connecting-to-postgres) documents transaction pooling for serverless connections and its prepared-statement limitation.
- [Supabase database security](https://supabase.com/docs/guides/database/secure-data) supports a private server-only access design; [custom schema exposure](https://supabase.com/docs/guides/api/using-custom-schemas) is explicit, so the private schema will not be exposed.
- [Supabase Cron](https://supabase.com/docs/guides/cron) supports scheduled HTTP requests. It invokes the Next.js TypeScript scoring route rather than scoring in a database job or Python worker.
- [Vercel Hobby](https://vercel.com/docs/plans/hobby) is limited to personal, non-commercial use, consistent with the use confirmed here. Free services still have capacity/availability limits; deployment guidance will describe the then-current limits and any Supabase inactivity pausing. No claim of unlimited attempts or guaranteed always-on free hosting is made.

The project will not be deployed, seeded remotely or advanced to Phase 2a until Phase 1 is confirmed.
