import 'server-only';
import { transaction } from './db';
import { requireValue } from './errors';
import { contentHash,stemHash } from './question-rules';
import { overlap } from './import-format';
import { planCbt,type Candidate } from './balance';
import type { QuestionImport,Letter } from '../types';
import { balancedPositions,optionTokens,shuffle } from './attempt-core';
// Exported for seed and integration tests. The routes always authenticate first.
export async function bulkImport(questions:QuestionImport[]) {
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');
    const existing=(await db.query('select id,text,stem_hash,content_hash,deleted_at from private.questions')).rows;
    const result={received:questions.length,imported:0,duplicates:0,flagged:0,conflicts:0,assigned_to_cbts:0};
    for(const q of questions){
      const stem=stemHash(q),content=contentHash(q);const match=existing.find(x=>x.id===q.id||x.stem_hash===stem);
      if(match){
        const same=match.content_hash===content;result[same?'duplicates':'conflicts']++;
        await db.query('insert into private.import_reviews(source_id,reason,payload) values($1,$2,$3)',[q.id,same?'DUPLICATE_IMPORT':'ID_OR_STEM_CONFLICT',JSON.stringify(q)]);continue;
      }
      const possible=existing.filter(x=>overlap(q.text,x.text)>=0.88).map(x=>x.id);
      // All new imports await explicit human verification, regardless of the uploaded review_status.
      const status=q.review_status==='uncertain'?'uncertain':'needs_review';
      await db.query(`insert into private.questions(id,text,options,correct_answer,explanation,course,source_type,review_status,cbt_id,stem_hash,content_hash) values($1,$2,$3,$4,$5,$6,$7,$8,null,$9,$10)`,[q.id,q.text,JSON.stringify(q.options),q.correct_answer,q.explanation,q.course,q.source_type,status,stem,content]);
      existing.push({id:q.id,text:q.text,stem_hash:stem,content_hash:content,deleted_at:null});result.imported++;result.flagged++;
      if(possible.length)await db.query('insert into private.import_reviews(source_id,reason,payload) values($1,$2,$3)',[q.id,'POSSIBLE_CONCEPT_DUPLICATE',JSON.stringify({question:q,candidate_ids:possible})]);
    }
    await db.query('insert into private.admin_audit(action,details) values($1,$2)',['bulk_import',JSON.stringify(result)]);return result;
  });
}
export async function markVerified(ids:string[],reviewNote:string,distinctConfirmed=false,expectedRevisions?:Record<string,number>) {
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');
    const questions=(await db.query('select id,cbt_id,revision from private.questions where id=any($1::uuid[]) and deleted_at is null for update',[ids])).rows;
    requireValue(questions.length===ids.length,400,'Some question IDs were not found.');
    requireValue(!expectedRevisions||questions.every(q=>expectedRevisions[q.id]===q.revision),409,'A selected question changed. Reload and review it again.');
    const holds=await db.query(`select count(*)::int n from private.import_reviews where source_id=any($1::text[]) and reason='POSSIBLE_CONCEPT_DUPLICATE'`,[ids]);
    requireValue(!holds.rows[0].n||distinctConfirmed,409,'Possible duplicate: compare the items and explicitly confirm distinct learning objectives before verification.');
    await db.query(`update private.questions set review_status='verified' where id=any($1::uuid[])`,[ids]);
    await db.query('insert into private.admin_audit(action,details) values($1,$2)',['mark_verified',JSON.stringify({ids,review_note:reviewNote,distinct_objectives_confirmed:distinctConfirmed})]);
    return {verified:questions.length,automatically_assigned:0};
  });
}
export async function allocateFutureCbts(maximum:number) {
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');
    const bank=(await db.query(`select id,course,cbt_id,options,correct_answer from private.questions where deleted_at is null and review_status in ('verified','ai_generated') order by id for update`)).rows as (Candidate&{cbt_id:number|null;options:Record<Letter,string>;correct_answer:Letter})[];
    let pool=bank.filter(q=>q.cbt_id===null);const created:{id:number;questions:number;per_course:unknown}[]=[];let blocked:ReturnType<typeof planCbt>|undefined;
    for(let i=0;i<maximum;i++){
      const plan=planCbt(pool,bank);if(!plan.ids.length){blocked=plan;break;}
      const id=(await db.query(`insert into private.cbts(title,course_weights) values('New CBT',$1::jsonb) returning id`,[JSON.stringify(Object.fromEntries([...new Set(bank.map(q=>q.course))].map(c=>[c,bank.filter(q=>q.course===c).length/bank.length])))])).rows[0].id as number;
      await db.query(`update private.cbts set title=$2 where id=$1`,[id,`CBT ${id}`]);
      const positions=balancedPositions(plan.ids.length);
      const updates=plan.ids.map((qid,i)=>{const q=bank.find(q=>q.id===qid)!;const order=optionTokens(q.options,q.correct_answer,positions[i]);return {id:qid,options:Object.fromEntries(order.map((o,n)=>['ABCD'[n],o.text])),correct_answer:'ABCD'[positions[i]]};});
      await db.query(`update private.questions q set cbt_id=$1,options=x.options,correct_answer=x.correct_answer from jsonb_to_recordset($2::jsonb) as x(id uuid,options jsonb,correct_answer text) where q.id=x.id and q.cbt_id is null`,[id,JSON.stringify(updates)]);
      // Future tests stay unpublished until the admin reviews their balance and settings.
      created.push({id,questions:plan.ids.length,per_course:plan.quotas});const chosen=new Set(plan.ids);pool=pool.filter(q=>!chosen.has(q.id));
    }
    const result={created,remaining_pool:pool.length,shortfall:blocked?.shortfall??0,missing_courses:blocked?.missing??[],course_shortages:blocked?.shortages??[],balance_conflict:blocked?.balance_conflict??false,published:0};
    await db.query('insert into private.admin_audit(action,details) values($1,$2)',['allocate_future_cbts',JSON.stringify(result)]);return result;
  });
}

// A separate mode deliberately applies no course quotas and never includes AI-only drafts.
export async function allocateRandomVerifiedCbts(maximum?:number) {
  requireValue(maximum===undefined||Number.isSafeInteger(maximum)&&maximum>=1&&maximum<=10,400,'Create between1and10tests per request.');
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');
    const existing=(await db.query('select * from private.cbts order by id for update')).rows;
    // Lock existing memberships without transferring the entire assigned bank.
    await db.query('do $$ begin perform id from private.questions where cbt_id is not null order by id for update; end $$');
    const assigned=(await db.query("select md5(coalesce(jsonb_agg(q order by q.id)::text,'[]')) digest from private.questions q where cbt_id is not null")).rows[0].digest as string;
    const pool=(await db.query("select id from private.questions where deleted_at is null and review_status='verified' and cbt_id is null order by id for update")).rows as {id:string}[];
    const random=shuffle(pool);const count=Math.min(maximum??Number.MAX_SAFE_INTEGER,Math.floor(random.length/250));
    const created:{id:number;questions:number}[]=[];
    for(let i=0;i<count;i++){
      const ids=random.slice(i*250,(i+1)*250).map(q=>q.id);
      const id=(await db.query("insert into private.cbts(title,published,course_weights) values('New CBT',false,'{}'::jsonb) returning id")).rows[0].id as number;
      requireValue(id>10,409,'New tests must not replace CBTs 1–10.');
      await db.query('update private.cbts set title=$2 where id=$1',[id,`CBT ${id}`]);
      const result=await db.query("update private.questions set cbt_id=$1 where id=any($2::uuid[]) and cbt_id is null and deleted_at is null and review_status='verified' returning id",[id,ids]);
      requireValue(result.rows.length===250,409,'The eligible pool changed. No draft tests were created.');
      created.push({id,questions:250});
    }
    const previousIds=existing.map(c=>c.id);
    const unchanged=(await db.query('select * from private.cbts where id=any($1::int[]) order by id',[previousIds])).rows;
    const unchangedQuestions=(await db.query("select md5(coalesce(jsonb_agg(q order by q.id)::text,'[]')) digest from private.questions q where cbt_id=any($1::int[])",[previousIds])).rows[0].digest as string;
    requireValue(JSON.stringify(existing)===JSON.stringify(unchanged)&&assigned===unchangedQuestions,409,'Existing tests changed; allocation was rolled back.');
    const drafts=(await db.query("select c.id,c.published,count(q.id)::int questions,bool_and(q.review_status='verified' and q.deleted_at is null) eligible from private.cbts c join private.questions q on q.cbt_id=c.id where c.id=any($1::int[]) group by c.id,c.published",[created.map(c=>c.id)])).rows;
    requireValue(drafts.length===count&&drafts.every(c=>!c.published&&c.questions===250&&c.eligible),409,'Draft validation failed; allocation was rolled back.');
    const remaining=(await db.query("select count(*)::int n from private.questions where deleted_at is null and review_status='verified' and cbt_id is null")).rows[0].n as number;
    requireValue(remaining===pool.length-count*250,409,'Pool reconciliation failed; allocation was rolled back.');
    const result={created,remaining_pool:remaining,published:0,mode:'random_verified' as const};
    await db.query('insert into private.admin_audit(action,details) values($1,$2)',['allocate_random_verified_cbts',JSON.stringify(result)]);
    return result;
  });
}
