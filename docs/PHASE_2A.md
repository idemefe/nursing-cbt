# Phase 2a: source pruning, no conversion

The input ledger contains observed source candidates, not a claim that every candidate is a complete question. Its identifiers are frozen. Original text, options, supplied answers, raw blocks and source locations are preserved. Original files and OCR remain in the workspace's `work/` directory. The earlier 14,705 figure was provisional; this phase does not reuse it as a verified item total.

One-off Python tools under `tools/data/` are data preparation utilities only, never app runtime code. No new questions, distractors, explanations or answers were generated, and no CBTs were allocated. Supplied answers have not been certified clinically correct. Final publishable counts, eligibility after repair, converted-question deduplication and any trimming to 12,500 belong to Phase 2b.

## Matching and review

1. Confirmed full-file/item copies are linked to their originals before matching.
2. Exact matching uses Unicode/text/spelling normalisation and unordered option sets. It preserves numbers, negation, timing and clinical units. Short recall items retain context; generic prompts are not merged solely because their stems match.
3. RapidFuzz candidates use 94/100; sparse unigram/bigram TF-IDF candidates use cosine 0.90. Rare-token postings avoid an all-pairs matrix. Additional concept candidates use matching option sets with cosine >=0.55 and fuzzy >=65, or a shared expected answer and same course with cosine >=0.40. These are lexical candidate thresholds, not a guarantee of semantic equivalence. Numeric/negative clinical variants are retained by default.
4. Automatic near merging requires an identical normalised task and compatible keys plus matching options and protected features. Borderline pairs were reviewed in compact batches of up to 100, with options/source context inspected when needed. Frozen review sets and explicit KEEP_DISTINCT decisions remain private. Confirmed repeated photographs received a separate compact review.
5. Generated true/false items that explicitly repeat an already retained definition are concept duplicates. Different facts, option-dependent prioritisation scenarios, clinical contexts and treatment stages are preserved.
6. Eligibility removes narrowly defined trivia, unusable fragments, non-MCQ practical tasks, specified ambiguous items, a missing ECG stimulus and reference-backed outdated premises. Approval for limited corrections is reserved for flagged repairable items in 2b. Clinical reference links and exact reasons are stored in `data/private/reports/clinical_review_references.json` and review override files.
7. Relative value scores prefer clinical/prioritisation/application tasks and supplied keys, then recall; damaged OCR receives a penalty. A supplied key is not labelled verified merely because it exists. This phase applies the scores to duplicate tie-breaks, without prematurely trimming parent source items to a final MCQ target.

## Source limits and preservation

The RICHARD scan has three confirmed absent printed pages (267, 526, 538), affecting 33 numbered positions. Numbered slots are not manufactured into questions. Sequence alignment is diagnostic only: 18 further numbering windows require source/boundary checking during repair, not a claim of 18 additional absent questions. Repeated scanned photographs occur at PDF page pairs 31/32, 181/182 and 450/451.

OCR boundary anomalies were examined separately. Isolated answer continuations and corrupt fragments are removed as standalone candidates while their raw content and neighbouring-item recovery pointers are preserved. They may supply options/context during Phase 2b; they are not silently discarded from the original materials. Meaningful but damaged questions remain flagged for source repair. None are treated as ready-to-publish or clinically verified.

## Local reproducibility and checks

The frozen `source_items.jsonl`, `review_pairs_frozen.jsonl` and `reports/boundary_review_frozen.jsonl` are the inputs to the human/model review records. `record_source_review.py`, then `record_boundary_review.py`, reconstruct their main overrides and audit decisions. `supplemental_review_decisions.jsonl` preserves the separately reviewed repeated-page decisions. `deduplicate.py --finalise` rebuilds outputs and refuses finalisation if an eligible current pair lacks an explicit reviewed disposition.

`python3 -m unittest discover -s tools/data/tests -v` checks qualifiers/units/negation, immutable source facts, the removal/retention partition, course totals, ledger hash, review coverage, resolved representatives and provenance. No conversion or app tests run in this phase. Private source data and one-off tools are excluded from Vercel uploads; private data are also ignored by Git.

The public phase report is counts only. `outputs/phase-2a/removed_items.csv` contains exactly two columns, `id,reason_code`. All detailed text, keys, recovery pointers, scores and provenance remain private. Phase 2b requires the user's next confirmation.
