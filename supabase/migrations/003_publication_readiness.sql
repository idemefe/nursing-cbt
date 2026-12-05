-- Change validation functions only: preserve every question and existing CBT row.
create or replace function private.check_publication() returns trigger language plpgsql set search_path=pg_catalog,private as $$
declare total integer; verified integer; unique_ids integer; unique_stems integer; unique_content integer;
begin
 perform pg_advisory_xact_lock(703250);
 if new.published then
  if new.deleted_at is not null then raise exception 'A deleted test cannot be published';end if;
  select count(*),count(*) filter(where review_status='verified'),count(distinct id),count(distinct stem_hash),count(distinct content_hash)
   into total,verified,unique_ids,unique_stems,unique_content
   from private.questions where cbt_id=new.id and deleted_at is null;
  if total<>250 then raise exception 'A published CBT must contain exactly 250 questions';end if;
  if verified<>250 then raise exception 'All 250 questions must be verified before publication';end if;
  if unique_ids<>250 or unique_stems<>250 or unique_content<>250 then raise exception 'Duplicate questions must be resolved before publication';end if;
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
   or (old.review_status in ('verified','ai_generated')) is distinct from (new.review_status in ('verified','ai_generated'))
   or (old.review_status='verified' and new.review_status<>'verified');
 else changed=true;end if;
 if changed then
  if tg_op<>'INSERT' and old.cbt_id is not null then update private.cbts set published=false where id=old.cbt_id and published;end if;
  if tg_op<>'DELETE' and new.cbt_id is not null then update private.cbts set published=false where id=new.cbt_id and published;end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
