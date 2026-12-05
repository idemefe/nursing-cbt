# Phase 2b — conversion in progress

Source ledger remains frozen at 14,657 parent records. All retained source records, including reclassified items, remain traceable by source ID. No CBT allocation or app implementation has begun.

## Mechanical conversion

`tools/data/parse_keyed_mcqs.py` is a one-off preparation tool. It currently recognises 5,305 structurally complete keyed drafts without clinical rewriting. Of these, 1,602 have a usable supplied first-sentence rationale, while 3,703 require explanations. A further 9,352 source records require conversion or structural review. Drafts remain uncertain and unallocated until reviewed; these counts must not be added to completed review counts.

269 anatomy answer keys were recovered through exact section/question alignment. No key was guessed by positional offset. Matching preserves directional words, Greek receptor symbols and ionic charges. These distinctions are clinically significant and must not be removed by fuzzy-normalisation rules.

## Completed review batches

The authoritative resumable progress file is `data/private/phase_2b/progress.json`, exported to `outputs/phase-2b/progress-counts.json`. At this checkpoint, 1,262 source records have been reviewed: 864 draft MCQs produced and 398 source records excluded. There are 13,395 source records pending.

Anatomy: 662 effective source records processed, 477 questions produced, 185 excluded. All currently assigned anatomy records have had a first review. Fifty-four clinical records originally assigned anatomy were reclassified into their appropriate course queues, not deleted. Later cross-course deduplication and any further taxonomy corrections may change these totals.

Pharmacology: six batches, 600 source records processed, 387 questions produced, 213 source prompts excluded. The next input is `pharmacology-review-007-input.json`, prepared with the resumable preparer. A total of 88 course reclassifications across all subjects remain traceable in the override file; reclassification does not delete a source item.

Every question has four options, a selected answer, a one-sentence explanation of at most 25 words, provenance and a null CBT allocation. AI-reviewed questions use `ai_generated`, without claiming clinician sign-off. No final publishable count has been declared.

## Artifacts and provenance

- Batch JSON files: `outputs/phase-2b/anatomy/` and `outputs/phase-2b/pharmacology/`.
- Merged review-only draft: `outputs/phase-2b/reviewed-draft-questions.json` (contains completed review batches only).
- Counts: `outputs/phase-2b/progress-counts.json` and `reviewed-counts-per-course.csv`.
- Reversible exclusions: `outputs/phase-2b/removed-items-review.csv`.
- Detailed annotations: `data/private/phase_2b/reviews/*-config.json`, `*-explanations.tsv`, `*-audit.jsonl` and `*-skipped.jsonl`.
- Course overrides: `data/private/phase_2b/course_overrides.jsonl`; original source ledger untouched.

Native source photographs were inspected when OCR merged or lost usable question content. Recovered stems and choices are recorded with page evidence; incomplete extraction is not automatically treated as an unusable source. Printed RICHARD pages 267, 526 and 538 remain absent from the supplied file. Their missing questions have not been fabricated.

Explicit corrections include an incorrect rivaroxaban answer key, facial nerve motor deficit wording, unsafe delayed emergency escalation advice, blanket paediatric tetracycline restrictions, vancomycin infusion reaction priorities, an obsolete inhaler float test, incorrect 3-log percentage reduction, a wrong tds frequency key, blanket vitamin K restriction and overbroad first-line treatment claims. References accompany the relevant batches. Supplied rationales were reused when valid; inaccurate, missing or unsuitable sentences received reviewed replacements.

## Verification and remaining work

`tools/data/tests/test_phase_2b.py` checks frozen source integrity, exact answer matching, parser partitioning, recovered-key alignment, complete batch accounting, explicit limited edits, independent calculation checks and traceable correction of known wrong keys. The current suite passes 15 checks across Phases 2a and 2b, including independent arithmetic checks of all 18 reviewed calculation items and traceability of recovered diagrams and corrected keys. These are data integrity checks, not clinician certification.

Continue course-by-course conversion in batches of about 100. After all sources are processed, merge and deduplicate converted learning points across all courses, remove unresolved uncertain questions, compute the exact eligible total and follow the approved 12,500-question gate. If insufficient, report the exact count and options before any CBT construction. If sufficient, trim by value, balance courses and answer positions, then allocate 50 distinct CBTs of 250. Do not pad or start app implementation early.

All Python tools here are one-off content preparation scripts, not part of the future TypeScript application. Question keys, source materials and audit files must remain outside public web assets.


Parser-first reconciliation (21 October 2026): all 13,395 then-pending sources passed through the parser; 1,376 complete supplied-rationale drafts were exported without model writing and remain uncertain until clinical validation. The other 12,019 sources entered the model/source-review queue. Of the historic 625 reviewed drafts, 135 contain only mechanically selected source content and 490 contain model-authored or modified content. Classification compares supplied rationale, stem, options and preserved key, allowing scripted British spelling.

Only leftovers were issued to pharmacology-007: 20 sources, 12 questions, five duplicate exclusions and three context/ambiguity exclusions. Current reviewed totals: 1,282 processed, 876 questions, 406 excluded; 13,375 pending, of which 1,376 are already script-converted and 11,999 need model writing or source review. Provisional yield projection is 10,451 before outstanding validation and global deduplication (41 complete groups of 250 plus 201); this is not final eligibility or a guarantee. No CBT allocation or padding. Parser snapshots and conversion-counts.json preserve the before/after distinction.


Pharmacology-008 completed on 21 October 2026: 100 proposed leftovers were screened; three organism/financing questions were reclassified and remain queued, while 97 were processed into 55 questions and 42 exclusions (24 concept duplicates, one conflicting supplied answer, 17 further ambiguity/quality failures). F19-00241 raw options reveal A=using multiple medicines and C=correct medicine/dose/duration; the provided A was excluded, never guessed or repaired. Current totals: 1,379 processed, 931 reviewed questions, 448 excluded and 13,278 pending. Script-only pending full drafts remain 1,376, separate from 11,902 model/source-review leftovers. Historical 625 provenance remains 135 script-only and 490 model-authored/modified. All 15 integrity tests pass; final eligibility and global deduplication remain incomplete. Provisional observed-yield projection: 10,342 questions before remaining validation/deduplication, 41 complete 250-question groups plus 92; no CBT allocation.


## Continuous conversion checkpoint, 21 October 2026

Pharmacology 009–013, research-statistics 001–004, health-economics 001 and informatics 001–005 were completed without per-batch approval pauses. Current exact progress: 2,705 source records processed, 1,399 draft questions, 1,306 source exclusions, 11,952 sources pending. Of 1,399 drafts, 135 required no model writing and 1,264 include model writing or modification; the historic 625 provenance remains 135 script / 490 model. An additional 1,376 complete script-only drafts await semantic/clinical validation and are kept separate from reviewed drafts. No CBTs allocated.

There are 129 uncertain drafts excluded from the usable bank. External reference tools repeatedly failed; no external verification is claimed for these new held items. Fifteen large pharmacology source records remain deferred for multiobjective expansion/coverage review; they are neither silently excluded nor marked complete. The 70 calculation answers were independently checked, including dosing, infusion rates, volume, means, medians, probabilities and binary notation; all 15 integrity tests passed at this checkpoint. The original retained source hash is unchanged.

Research and informatics ordinary model conversion queues are exhausted, but their complete parser-only questions still need review. Further source reclassification can re-open a course queue. Health economics currently has only 42 draft questions; minimum course coverage and the 12,500 target are not assured. The provisional yield projection is 8,245 questions (32 complete groups of 250 and 245 remainder), before pending validation and global duplicate removal. This is not a final eligible total or permission to pad.

Original RICHARD physical PDF pages 376–396 (research), 526–531 (economics) and 85–95 (informatics) were inspected. Printed economics page 526 is still absent. Exact source recovery discrepancies are recorded in outputs/phase-2b/parser/raw-answer-recovery-audit.json; F04-00127 raw source says A while the parsed field erroneously said B. Raw source is immutable; clinical source conflicts are excluded without choosing a replacement key. Remaining flagged discrepancies require original source recovery.


### Subsequent safety review and supplied-rationale recovery

Quality-safety 001–002 brought the checkpoint to 2,834 processed sources: 1,477 draft questions and 1,357 exclusions. There are 168 uncertain drafts and 16 deferred multiobjective records; none are publishable. All 72 calculation items pass independent checks. Sixteen integrity tests now pass, including an exact original-text and exam/question/key alignment check for recovered explanations.

The new recover_supplied_rationales.py reads the five explicitly labelled F17 detailed-rationale sections and matches the supplied exam metadata, printed question number and quick/detailed answer letters. It recovers 1,119 usable source explanations across retained records, including 978 pending source records. No model-authored words are inserted into these rationales. The original ledger is unchanged. Parser output now has 2,720 full-source drafts with supplied explanations, and the pending-only fast path has 2,354 complete questions awaiting semantic/clinical review. The ordinary model/source-review queue has 9,469 records. Historical reviewed provenance remains 135 script-only / 490 model among the first 625 and 135 / 1,342 among the current 1,477. Newly recovered rationale text does not retroactively relabel earlier model writing as script writing.

Updated provisional yield estimate: 8,766 questions, or 35 full groups of 250 plus 16 remainder, before validation and global duplicate removal. There is no final eligible total and no CBT allocation. All ordinary safety conversion records are reviewed except the explicitly deferred F23-00280 multiobjective fragment; complete parser-only questions still require review. Community-health conversion is next.


## Continuous checkpoint, 22 October 2026

Completed community-health 001–005, anatomy 008, health-economics 002–003, primary-health-care 001–006, management-teaching 001–004 and home-health 001–002. Exact totals: 3,833 processed sources, 1,910 draft questions, 1,923 exclusions and 10,824 sources pending. Draft provenance is 135 script-only and 1,775 model-authored/modified; historical 625 stays 135/490. Separately 2,354 complete parser-only drafts await semantic validation, with 8,470 model/source-review leftovers. All 17 integrity checks pass, including 77 independent calculations.

External reference access recovered. Forty-three held drafts were reference-checked with per-item URLs and question-field hashes in reference_validation_ledger.jsonl, without claiming clinician sign-off. There are now 268 uncertain drafts. Policy-specific qualifications distinguish the 1988 National Health Policy, the NPHCDA Minimum Standards manual and the 2018 PHCUOR framework. The first routine measles-containing dose was checked against official nine-month scheduling during the MR transition. Incorrect supplied division-of-labour and home-based-records keys were excluded, not replaced.

All 1,048 duplicate exclusions trace to reviewed or still-pending representatives, but this does not establish complete semantic coverage or final global deduplication. Deferred multiobjective and reference queues remain pending and must be revisited. Ordinary management and home-health queues are exhausted; transfers and deferred review can reopen them. The current provisional projection is 8,485 before remaining validation and final deduplication: 33 full groups of 250 plus 235. Final eligible count remains unknown; no CBT allocation or app construction has begun.


## Continuous conversion checkpoint: 2,641 drafts

On 22 October 2026, foundations 001–010, nutrition 001–012 and microbiology 001–006 were completed without per-batch handbacks. Totals are 5,111 source records processed, 2,641 draft questions, 2,470 exclusions and 9,546 pending records. Historical provenance remains 135 script-only / 490 model among the first 625; current provenance is 135 / 2,506. There are 2,354 complete script-only drafts awaiting validation and 7,192 model/source-review leftovers. The provisional estimate is 8,711 before remaining validation and global deduplication (34 complete groups of 250 plus 211), not a final eligible count. No CBTs have been allocated.

Nineteen integrity checks pass, including 81 independently checked calculations, three explicit source-option/key extraction repairs and all 44 held-draft reference hashes. Three F15 inline-A option markers had been incorrectly parsed as answers; native text and immutable raw blocks explicitly provide B. The recovered original options/keys are documented without altering the frozen source ledger. An incomplete RDA definition was excluded after recovery rather than silently corrected.

Duplicate auditing now follows additional representative links as well as the primary link: 1,311 source exclusions and 1,316 links resolve to reviewed or explicitly pending records. This does not prove final semantic completeness. There remain 633 uncertain drafts, 33 deferred multiobjective records and 173 deferred source/reference records. Ordinary foundations, nutrition and microbiology model queues are exhausted except for new reclassifications; reference, expansion and clinical validation remain outstanding.
