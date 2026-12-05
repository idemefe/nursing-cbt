# Phase 3 — public practice app

> Historical Phase 3 checkpoint. For the current results and full admin implementation, see [Phases 4–5](PHASE_4_5.md).

The user authorised the 10 existing CBTs on 23 October 2026, replacing the original 50-test launch gate. No additional source conversion is included in this phase.

## Implemented

- Next.js App Router with TypeScript and plain CSS. Supabase Postgres is the production database; the `pg` driver runs only on the server. It issues unnamed queries and uses one connection per warm instance, avoiding prepared-statement and pipelining limitations of the transaction pooler.
- Public library, optional name, shuffled questions and freshly tokenised/shuffled options, one-question view, keyboard-accessible choices, navigator, previous/next, clearing answers and unanswered-question confirmation.
- Server-recorded start/deadline and immutable question snapshots. Refreshes resume the existing attempt; idempotent start keys prevent duplicate attempts on a retried start. An anonymous httpOnly cookie owns the attempt. A copied attempt URL cannot open somebody else's answers.
- Local device drafts persist immediately. Server saves are debounced and retried after reconnection. Revision checks reject stale-tab overwrites. The interface offers an explicit reload of saved server answers when two tabs conflict.
- Production service worker caches visited public page shells and static assets, never APIs or admin pages. An already visited attempt can reopen offline; new attempts require connectivity. Timed-out attempts are locked immediately on the device. The server finalises expired attempts on the next request; it does not need an always-running serverless timer. Answers arriving after the deadline are not accepted.
- The submit route grades server snapshots transactionally and records a receipt. A minimal server scoring primitive is required for safe expiration and submission. The score/review experience remains Phase 4; no results review screen is claimed here.
- Private seed: 10 published CBTs × 250, plus 166 unallocated eligible questions. The 10 source CBT exports are copied unchanged.

## Content boundaries

`data/private/app/flagged-drafts.json` contains all 5,650 flagged drafts, with `review_status: uncertain` and no CBT assignment. `pending-sources.json` preserves all 1,137 unconverted source records for later work. Neither file is automatically seeded or imported by runtime routes, and neither is in `public/`. The existing full audit exports remain unchanged.

The runtime seed has 2,666 eligible drafts, not a claim of clinician verification. `ai_generated` and `verified` are kept distinct. The source question count does not imply complete NMCN coverage.

## Future admin workflow foundation

Protected server endpoints are implemented now because the user explicitly requested the import/verification path. The full question-management dashboard is Phase 5.

1. `POST /api/admin/login`: password checked using scrypt and constant-time comparison; an eight-hour httpOnly cookie establishes the session. Database-backed rate limits work across serverless instances. All admin mutations require the exact configured Origin.
2. `POST /api/admin/import`: `{format:"json",data:[...]}` or `{format:"csv",data:"..."}`. Batches contain 1–250 questions. JSON uses the exact existing nine-field export contract. CSV can use a JSON `options` column or separate `A,B,C,D` columns. All new imports are unallocated and uncertain/needs_review, even if the uploaded file says verified. Exact duplicates are recorded and skipped; changed keys or reused IDs are retained as review payloads and cannot overwrite existing items. High token overlap (Dice≥0.88) creates a possible-concept-duplicate review hold. This lexical screen is not a claim of complete semantic deduplication.
3. `POST /api/admin/verify`: `{ids:[...],reviewed:true,review_note:"..."}`. This authenticated, explicit review action promotes unallocated items to verified. Possible-concept holds additionally require `distinct_objectives_confirmed:true`, after comparing their learning objectives. No answer is silently guessed or corrected by this action. Exact stem uniqueness remains enforced by the database.
4. `POST /api/admin/allocate`: `{maximum:1}`. Unallocated eligible questions form new 250-question CBTs. Largest-remainder course quotas use the eligible bank's course shares with at least one question from each course. Insufficient course quotas leave the pool untouched and return per-course shortages; questions are never repeated or padded. New CBTs remain unpublished for review. Existing 10 CBTs are not rearranged.

Every import, verification and allocation is transactional and audited. A shared transaction lock serialises competing admin operations. One `cbt_id` per question prevents multiple-CBT membership. Database publication checks require 250 eligible questions and 19 courses; membership edits automatically unpublish affected tests. Immutable attempt snapshots preserve historical attempts if questions are later edited.

## Running locally

Use Node 22 or newer and pnpm. Install packages with `pnpm install`. Copy `.env.example` to `.env.local` and fill the Supabase connection values; no credentials are included in this project. `pnpm migrate` creates the schema once; `pnpm seed` loads the authorised bank. `pnpm dev` opens the app locally. A database outage leaves the practice library visible but prevents starting a test; there is no production mock storage.

`pnpm typecheck`, `pnpm test` and `pnpm build` are the verification commands. Test-only PGlite runs real Postgres SQL in memory; it is never a production storage option. Private data is excluded from deployment; run the seed locally against Supabase before deploying the app.

## Files and next phases

- Runtime: `src/`, SQL migration, generated service worker, framework/package configuration.
- Maintenance commands: TypeScript under `tools/app/` for schema/seed/password setup; these are not browser routes.
- One-off/throwaway content preparation: Python under `tools/data/`; never imported by Next.js or run on Vercel.
- Phase 4: public scores and paginated wrong/skipped-answer review.
- Phase 5: complete admin dashboard, settings, editing, exports, publication controls and analytics.
- Phase 6: step-by-step Supabase/Vercel deployment guide and live-device acceptance checks.
