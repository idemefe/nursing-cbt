alter table private.questions add column deleted_at timestamptz;
alter table private.questions add column revision integer not null default 1;
alter table private.cbts add column deleted_at timestamptz;
alter table private.cbts add column revision integer not null default 1;
alter table private.cbts add column course_weights jsonb not null default '{}'::jsonb;
-- Freeze the existing bank's proportions so later imports do not invalidate old tests.
with weights as (
 select jsonb_object_agg(course,share) data from (
 select course,count(*)::numeric / sum(count(*)) over() share from private.questions where deleted_at is null and review_status in ('verified','ai_generated') group by course
 ) x
) update private.cbts set course_weights=coalesce(weights.data,'{}'::jsonb) from weights;
create table private.question_history (
 question_id uuid not null, revision integer not null, snapshot jsonb not null,
 archived_at timestamptz not null default now(), primary key(question_id,revision)
);
alter table private.question_history enable row level security;
revoke all on private.question_history from public;
grant select,insert on private.question_history to nursing_runtime;
create policy backend_only on private.question_history for all to nursing_runtime using(true) with check(true);
create index import_reviews_source on private.import_reviews(source_id,reason);
create index question_text_search on private.questions using gin(to_tsvector('simple',text));
create index attempt_items_missed on private.attempt_items(question_id) where is_correct=false;
create index attempts_cbt_status on private.attempts(cbt_id,status);
create function private.archive_question() returns trigger language plpgsql set search_path=pg_catalog,private as $$
begin
 insert into private.question_history(question_id,revision,snapshot) values(old.id,old.revision,to_jsonb(old));
 new.revision=old.revision+1;
 return new;
end $$;
create trigger archive_question before update on private.questions for each row execute function private.archive_question();
create function private.increment_cbt_revision() returns trigger language plpgsql set search_path=pg_catalog,private as $$
begin new.revision=old.revision+1;return new;end $$;
create trigger increment_cbt_revision before update on private.cbts for each row execute function private.increment_cbt_revision();
create or replace function private.check_publication() returns trigger language plpgsql set search_path=pg_catalog,private as $$
begin
 perform pg_advisory_xact_lock(703250);
 if new.published then
  if new.deleted_at is not null then raise exception 'A deleted test cannot be published';end if;
  if (select count(*) from private.questions where cbt_id=new.id and deleted_at is null and review_status in ('verified','ai_generated'))<>250 then
   raise exception 'A published CBT must contain exactly 250 eligible questions';
  end if;
  if (select count(distinct course) from private.questions where cbt_id=new.id and deleted_at is null)<>18 then
   raise exception 'A published CBT must contain all 18 courses';
  end if;
  if new.course_weights='{}'::jsonb then
   select coalesce(jsonb_object_agg(course,share),'{}'::jsonb) into new.course_weights from (
    select course,count(*)::numeric/sum(count(*)) over() share from private.questions where deleted_at is null and review_status in ('verified','ai_generated') group by course
   ) x;
  end if;
  if exists(
   select 1 from jsonb_each_text(new.course_weights) w
   where (select count(*) from private.questions q where q.cbt_id=new.id and q.deleted_at is null and q.course=w.key)
   not between greatest(1,floor(250*w.value::numeric+0.000000001)) and greatest(1,ceil(250*w.value::numeric-0.000000001))
  ) then raise exception 'Course proportions must be balanced before publishing';end if;
 end if;
 return new;
end $$;
create or replace function private.protect_published_membership() returns trigger language plpgsql set search_path=pg_catalog,private as $$
declare changed boolean;
begin
 perform pg_advisory_xact_lock(703250);
 if tg_op='UPDATE' then
  changed=old.cbt_id is distinct from new.cbt_id or old.deleted_at is distinct from new.deleted_at
   or old.text is distinct from new.text or old.options is distinct from new.options
   or old.correct_answer is distinct from new.correct_answer or old.explanation is distinct from new.explanation
   or old.course is distinct from new.course
   or (old.review_status in ('verified','ai_generated')) is distinct from (new.review_status in ('verified','ai_generated'));
 else changed=true;end if;
 if changed then
  if tg_op<>'INSERT' and old.cbt_id is not null then update private.cbts set published=false where id=old.cbt_id and published;end if;
  if tg_op<>'DELETE' and new.cbt_id is not null then update private.cbts set published=false where id=new.cbt_id and published;end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function private.archive_question(),private.increment_cbt_revision() from public;
grant execute on function private.archive_question(),private.increment_cbt_revision() to nursing_runtime;
