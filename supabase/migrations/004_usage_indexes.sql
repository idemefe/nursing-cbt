-- Additive access paths only: no question, CBT, attempt, timer or scoring changes.
create index if not exists attempt_items_review_page
 on private.attempt_items(attempt_id,position) where is_correct=false;
create index if not exists questions_live_browse
 on private.questions(created_at desc,id) where deleted_at is null;
