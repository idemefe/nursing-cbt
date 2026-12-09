import 'server-only';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { transaction,database } from './db';
import { requireValue } from './errors';
import { grade,isExpired,optionTokens,balancedPositions,publicView,shuffle,validateAnswers,type AttemptRow,type ItemRow } from './attempt-core';
export async function listCbts() {
  const result=await database().query(`select c.id,c.title,c.duration_minutes,count(q.id)::int question_count from private.cbts c join private.questions q on q.cbt_id=c.id where c.published and c.deleted_at is null and q.deleted_at is null group by c.id order by c.id`);
  return result.rows.map(r=>({id:r.id,title:r.title,duration_minutes:r.duration_minutes,question_count:r.question_count}));
}
async function getItems(db:PoolClient,id:string,gradingOnly=false):Promise<ItemRow[]> {
  const columns=gradingOnly?'id,question_id,correct_answer,option_order,selected_token':'*';
  return (await db.query(`select ${columns} from private.attempt_items where attempt_id=$1 order by position`,[id])).rows;
}
export async function startAttempt(owner:string,cbtId:number,startKey:string,name:string) {
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(hashtext($1))',[owner]);
    const existing=await db.query('select * from private.attempts where visitor_hash=$1 and start_key=$2',[owner,startKey]);
    if(existing.rowCount){requireValue(existing.rows[0].cbt_id===cbtId,409,'Start request already used for another test.');return {id:existing.rows[0].id};}
    const cbt=(await db.query('select * from private.cbts where id=$1 and published and deleted_at is null for share',[cbtId])).rows[0];requireValue(cbt,404,'This test is not available.');
    const qs=(await db.query(`select * from private.questions where cbt_id=$1 and deleted_at is null and review_status in ('verified','ai_generated') order by id`,[cbtId])).rows;
    requireValue(qs.length===250,409,'This test is being updated. Please choose another.');
    const now=(await db.query('select clock_timestamp() as now')).rows[0].now as Date;const deadline=cbt.duration_minutes?new Date(now.getTime()+cbt.duration_minutes*60000):null;const id=randomUUID();
    const inserted=(await db.query(`insert into private.attempts(id,visitor_hash,start_key,cbt_id,title,display_name,started_at,deadline_at,pass_mark) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning revision`,[id,owner,startKey,cbtId,cbt.title,name||null,now,deadline,cbt.pass_mark])).rows[0];
    // One bulk insert keeps setup affordable over the Supabase pooler.
    const targets=balancedPositions(qs.length);
    const rows=shuffle(qs).map((q,position)=>({id:randomUUID(),attempt_id:id,question_id:q.id,position,text:q.text,options:q.options,correct_answer:q.correct_answer,explanation:q.explanation,option_order:optionTokens(q.options,q.correct_answer,targets[position])}));
    await db.query(`insert into private.attempt_items(id,attempt_id,question_id,position,text,options,correct_answer,explanation,option_order) select id,attempt_id,question_id,position,text,options,correct_answer,explanation,option_order from jsonb_to_recordset($1::jsonb) as x(id uuid,attempt_id uuid,question_id uuid,position int,text text,options jsonb,correct_answer text,explanation text,option_order jsonb)`,[JSON.stringify(rows)]);
    const attemptRow:AttemptRow={id,title:cbt.title,status:'in_progress',started_at:now,deadline_at:deadline,revision:Number(inserted?.revision??1),pass_mark:cbt.pass_mark,submission_reason:''};
    const itemRows:ItemRow[]=rows.map(r=>({...r,selected_token:null}));
    return {id,view:publicView(attemptRow,itemRows,now)};
  });
}
async function finish(db:PoolClient,a:AttemptRow,items:ItemRow[],reason:string,now:Date) {
  const score=grade(items,a.pass_mark);
  await db.query(`update private.attempt_items i set is_correct=x.correct from jsonb_to_recordset($1::jsonb) as x(id uuid,correct boolean) where i.id=x.id`,[JSON.stringify(score.marks)]);
  await db.query(`update private.attempts set status='submitted',submitted_at=$2,submission_reason=$3,score_correct=$4,score_total=$5,percentage=$6,passed=$7,revision=revision+1 where id=$1`,[a.id,now,reason,score.correct,score.total,score.percentage,score.passed]);
  a.status='submitted';a.submission_reason=reason;a.revision++;
}
export async function attemptOperation(owner:string,id:string,action:'read'|'save'|'submit',input?:{revision:number;answers:unknown},compact=false,knownRevision?:number) {
  return transaction(async db=>{
    const a=(await db.query('select * from private.attempts where id=$1 and visitor_hash=$2 for update',[id,owner])).rows[0] as AttemptRow|undefined;
    requireValue(a,404,'Attempt not found in this browser.');
    const now=(await db.query('select clock_timestamp() as now')).rows[0].now as Date;
    // Always check the database deadline under the same row lock; no cached timer or score.
    let items:ItemRow[]|undefined;
    if(a.status==='in_progress'&&isExpired(a,now)){items=await getItems(db,id,true);await finish(db,a,items,'time_limit',now);}
    let saved:Record<string,string|null>|undefined;
    if(a.status==='in_progress'&&action!=='read') {
      requireValue(input&&Number.isSafeInteger(input.revision),400,'Answer revision required.');
      requireValue(input.revision===a.revision,409,'Answers changed in another tab. Reload the saved attempt before continuing.');
      requireValue(input.answers&&typeof input.answers==='object'&&!Array.isArray(input.answers),400,'Invalid answers.');
      const ids=Object.keys(input.answers);requireValue(ids.length<=250,400,'Too many answers.');
      // Fetch token membership for this batch only, never the full question/key payload on autosave.
      const candidates=ids.length?(await db.query('select id,option_order from private.attempt_items where attempt_id=$1 and id::text=any($2::text[])',[id,ids])).rows:[];
      const answers=validateAnswers(candidates,input.answers);saved=answers;
      const updates=Object.entries(answers).map(([item_id,token])=>({item_id,token}));
      if(updates.length)await db.query(`update private.attempt_items i set selected_token=x.token from jsonb_to_recordset($1::jsonb) as x(item_id uuid,token uuid) where i.id=x.item_id and i.attempt_id=$2 and i.selected_token is distinct from x.token`,[JSON.stringify(updates),id]);
      await db.query('update private.attempts set revision=revision+1 where id=$1',[id]);a.revision++;
      if(action==='submit'){items=await getItems(db,id,true);await finish(db,a,items,'user',now);}
    }
    if(a.status==='submitted')return publicView(a,[],now);
    if(compact){
      const complete=action==='read'&&knownRevision!==a.revision;
      const selections=complete?Object.fromEntries((await db.query('select id,selected_token from private.attempt_items where attempt_id=$1',[id])).rows.map(q=>[q.id,q.selected_token])):saved||{};
      return {...publicView(a,[],now),questions_unchanged:true as const,selections,...(complete?{selections_complete:true as const}:{})};
    }
    items=await getItems(db,id);
    return publicView(a,items,now);
  });
}
