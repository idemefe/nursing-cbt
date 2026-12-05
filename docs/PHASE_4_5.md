# Phases 4 and 5 — results and administration

Status: implemented and verified locally. The production Supabase project and Vercel deployment are not connected yet. Deployment remains Phase 6. The 10 authorised CBT files, 5,650 uncertain drafts and 1,137 pending source records are preserved; no source conversion was performed in these phases.

## Phase 4: results

After submission, the taker sees correct/total, percentage, pass/fail against the attempt's stored pass mark, and separate incorrect/skipped counts. Only wrong and skipped questions are reviewed, ten at a time. Reviews retain the exact wording, shuffled option labels and explanations captured when the attempt began, even after an admin edits or deletes the original question or CBT. The credit footer appears on the home and results screens, never during a test.

The results API checks the anonymous browser's httpOnly session and refuses access before submission. Expired attempts are finalised server-side before results are released. Correct keys are compared and scores computed only on the server. Public responses before submission still use explicit answer-free fields. Review responses never contain course or source metadata.

## Phase 5: administration

Open `/admin` directly; it is not linked from the public interface. Sign in with the password corresponding to `ADMIN_PASSWORD_HASH`. New password hashes use `scrypt:salt:hash`, which can be copied into `.env.local` without dollar-sign expansion; existing dollar-delimited hashes remain supported. The scrypt comparison, httpOnly/secure production cookie, database-backed rate limits and same-origin mutation checks protect every admin API.

The interface provides:

- Dashboard totals, attempts and average submitted scores per CBT, plus the ten most frequently missed questions and skipped counts.
- Question search, course/status/CBT filters, an unallocated-pool filter, paging, full editing, creation, bulk verification, recoverable deletion and restoration.
- A review note and explicit confirmation for verification. Revision checks reject approval of a question that changed after the reviewer loaded it. Possible concept duplicates require comparison and confirmation of distinct learning objectives. Exact stem uniqueness cannot be bypassed by verification.
- Moving questions or swapping with a destination question. Full CBTs require a swap. Affected tests are unpublished until counts and course balance are reviewed. Same-course swaps preserve course counts.
- CBT creation, renaming, recoverable deletion/restoration, timer settings including untimed, pass marks and publication controls. Existing attempts retain their original timer/pass-mark snapshots.
- JSON/CSV file import in automatic batches of 100. JSON uses the existing nine-field export format. CSV accepts a quoted JSON options column or separate A/B/C/D columns. Imported items are unallocated and uncertain/needs_review, even when a file claims verified. Exact duplicates and conflicting records are preserved in import-review records rather than overwriting questions. A failed batch does not partially write; earlier completed batches remain and retries skip duplicates.
- Downloading filtered questions as JSON in the same import format. Downloads are collected in pages of 250 to stay within server response limits. Exports include keys and are authenticated admin-only downloads.
- Import-review records and the activity log.

Question and CBT deletion is soft deletion. Restored questions return to the pool; restored CBTs are empty drafts. Attempt history is preserved. Previous question versions are retained in `private.question_history`. Admin mutations are transactional, audited and serialised using the existing shared lock.

## Future CBTs and balance

New tests draw only eligible, unallocated questions. Course quotas use largest-remainder allocation with at least one question from each of the 19 courses. Missing course quotas block allocation and return specific shortages; the app never pads or repeats questions. New CBTs remain unpublished. If the whole-question rounding ranges cannot accommodate all 19 courses in 250 positions, allocation reports that conflict instead of creating an unpublishable test.

Course weights are frozen when a CBT is prepared. Later additions therefore do not invalidate an old CBT's proportions. Publication is checked in both the interface and the database: exactly 250 eligible questions, all 19 courses, and each course within the whole-question rounding range of its frozen share. New-test keys and each freshly shuffled attempt use 62/63 positions per answer letter without changing correct-option text.

## Schema upgrade

Apply migrations in order: `001_app.sql`, then `002_admin.sql`. The maintenance command `pnpm migrate` now tracks applied migration names and SHA-256 hashes. It can recognise the earlier manually installed Phase 3 schema and apply only the upgrade. Changed, already-applied migrations are rejected. The tracking table is withheld from the runtime role.

For a fresh database, migrate before running `pnpm seed`. The private seed includes only 2,500 allocated questions and 166 eligible reserve questions. The uncertain and pending files remain separate and are not automatically seeded. To review an uncertain draft later, import its question file into the review pool and use the explicit review workflow. Pending source records are not MCQs and must not be imported as questions.

The original Python scripts under `tools/data/` remain one-off content-preparation tools, not runtime code. TypeScript under `tools/app/` supplies maintenance commands; `tests/` and its disposable preview database are excluded from deployment. No real admin credential or Supabase credential is included in the package.

## Verification

- 49 automated checks cover data integrity, scoring, deadline enforcement, answer privacy, results access/pagination, historical snapshots, imports, revision conflicts, recovery, swaps, settings and proportional allocation.
- 19 HTTP security checks cover protected endpoints, CSRF rejection, login-cookie attributes, rate limiting and the private-data URL boundary.
- TypeScript checking and the Next.js production build pass.
- Browser checks cover login/dashboard, the paged question list, creating and explicitly verifying a disposable software fixture, the CBT balance table, shortage reporting, import/export controls, submission-to-results and review pagination. Phone-width results are checked for readable layout and no horizontal overflow.
- No live Supabase connection, Vercel deployment or physical Android-device test is claimed. Those belong to Phase 6.
