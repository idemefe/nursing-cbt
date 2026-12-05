import 'server-only';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { database,transaction } from './db';
import { ApiError,requireValue } from './errors';
import { contentHash,stemHash,validateQuestion } from './question-rules';
import { overlap } from './import-format';
import { filters,whereQuestions } from './admin-query';
import { COURSES,canonicalCourse,mergeCourseCounts } from '../courses';
import type { AdminCbt,AdminQuestion,AdminStats,QuestionImport } from '../types';
type Queryable=Pick<PoolClient,'query'>;
async function audit(db:Queryable,action:string,details:unknown){await db.query('insert into private.admin_audit(action,details) values($1,$2)',[action,JSON.stringify(details)]);}
export async function listQuestions(params:URLSearchParams,page=1,size=25){
  const {clause,values}=whereQuestions(filters(params));const db=database();
  const total=Number((await db.query(`select count(*)::int n from private.questions q where ${clause}`,values)).rows[0].n);
  const rows=(await db.query(`select q.* from private.questions q where ${clause} order by q.created_at desc,q.id limit $${values.length+1} offset $${values.length+2}`,[...values,size,(page-1)*size])).rows;
  const ids=rows.map(q=>q.id);
  const holds=ids.length?(await db.query(`select source_id,payload from private.import_reviews where source_id=any($1::text[]) and reason='POSSIBLE_CONCEPT_DUPLICATE'`,[ids])).rows:[];
  const candidateIds=[...new Set(holds.flatMap(h=>h.payload.candidate_ids||[]))];
  const candidates=candidateIds.length?(await db.query('select id,text from private.questions where id=any($1::uuid[])',[candidateIds])).rows:[];
  const questions=rows.map(row=>({...questionShape(row),revision:row.revision,deleted_at:row.deleted_at,duplicate_candidates:candidates.filter(c=>holds.some(h=>h.source_id===row.id&&h.payload.candidate_ids?.includes(c.id)))})) as AdminQuestion[];
  return {questions,total,page,page_size:size};
}
export function questionShape(q:QuestionImport):QuestionImport {
  return {id:q.id,text:q.text,options:q.options,correct_answer:q.correct_answer,explanation:q.explanation,course:canonicalCourse(q.course) as QuestionImport['course'],source_type:q.source_type,review_status:q.review_status,cbt_id:q.cbt_id};
}
export async function exportQuestions(params:URLSearchParams,page:number){
  const {clause,values}=whereQuestions(filters(params));const db=database();const size=250;
  const total=Number((await db.query(`select count(*)::int n from private.questions q where ${clause}`,values)).rows[0].n);
  const rows=(await db.query(`select q.* from private.questions q where ${clause} order by q.id limit $${values.length+1} offset $${values.length+2}`,[...values,size,(page-1)*size])).rows;
  return {questions:rows.map(questionShape),total,page,page_size:size};
}
function reviewConfirmed(reviewed:boolean,note:string){requireValue(!reviewed||note.trim().length>=5&&note.length<=1000,400,'Record a review note before marking a question verified.');}
export async function saveQuestion(input:unknown,expectedRevision:number|null,reviewed:boolean,note:string,distinctConfirmed=false){
  let q:QuestionImport;try{q=validateQuestion(input);}catch(e){throw new ApiError(400,(e as Error).message);}reviewConfirmed(reviewed,note);
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');
    const old=(await db.query('select * from private.questions where id=$1 for update',[q.id])).rows[0];
    if(expectedRevision===null)requireValue(!old,409,'This question ID already exists.');
    else requireValue(old&&old.deleted_at===null&&old.revision===expectedRevision,409,'This question changed. Reload it before saving.');
    const others=(await db.query('select id,text,stem_hash from private.questions where id<>$1',[q.id])).rows;
    requireValue(!others.some(x=>x.stem_hash===stemHash(q)),409,'An identical question already exists, possibly in the deleted list. Restore or edit that record instead.');
    const possible=others.filter(x=>overlap(q.text,x.text)>=0.88);
    requireValue(!reviewed||!possible.length||distinctConfirmed,409,'Similar questions exist. Compare their learning objectives and confirm they are distinct before verification.');
    q={...q,review_status:reviewed?'verified':q.review_status==='uncertain'?'uncertain':'needs_review',cbt_id:reviewed&&old?old.cbt_id:null};
    if(old)await db.query(`update private.questions set text=$2,options=$3,correct_answer=$4,explanation=$5,course=$6,source_type=$7,review_status=$8,cbt_id=$9,stem_hash=$10,content_hash=$11 where id=$1`,[q.id,q.text,JSON.stringify(q.options),q.correct_answer,q.explanation,q.course,q.source_type,q.review_status,q.cbt_id,stemHash(q),contentHash(q)]);
    else await db.query(`insert into private.questions(id,text,options,correct_answer,explanation,course,source_type,review_status,cbt_id,stem_hash,content_hash) values($1,$2,$3,$4,$5,$6,$7,$8,null,$9,$10)`,[q.id,q.text,JSON.stringify(q.options),q.correct_answer,q.explanation,q.course,q.source_type,q.review_status,stemHash(q),contentHash(q)]);
    if(possible.length)await db.query('insert into private.import_reviews(source_id,reason,payload) values($1,$2,$3)',[q.id,'POSSIBLE_CONCEPT_DUPLICATE',JSON.stringify({question:q,candidate_ids:possible.map(x=>x.id)})]);
    await audit(db,old?'edit_question':'create_question',{id:q.id,previous_revision:old?.revision,reviewed,review_note:note,distinct_objectives_confirmed:distinctConfirmed});
    return {id:q.id,review_status:q.review_status,warning:old?.cbt_id?'The affected test is unpublished if its question content changed. Check its count and course balance before publishing.':null};
  });
}
export async function deleteOrRestoreQuestion(id:string,revision:number,restore=false){
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');
    const q=(await db.query('select * from private.questions where id=$1 for update',[id])).rows[0];
    requireValue(q&&q.revision===revision,409,'This question changed. Reload before continuing.');
    requireValue(restore?Boolean(q.deleted_at):!q.deleted_at,409,restore?'Question is already active.':'Question is already deleted.');
    await db.query(`update private.questions set deleted_at=${restore?'null':'now()'},cbt_id=null where id=$1`,[id]);
    await audit(db,restore?'restore_question':'delete_question',{id,previous_cbt:q.cbt_id});
    return {id,restored:restore,recoverable:true,warning:q.cbt_id?'The affected test is now unpublished and has fewer than 250 questions.':null};
  });
}
export async function moveQuestion(id:string,revision:number,target:number|null,swapId:string|null){
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');
    const rows=(await db.query('select * from private.questions where id=any($1::uuid[]) and deleted_at is null for update',[[id,...(swapId?[swapId]:[])]] )).rows;
    const q=rows.find(x=>x.id===id),swap=rows.find(x=>x.id===swapId);
    requireValue(q&&q.revision===revision,409,'This question changed. Reload before moving.');
    requireValue(['verified','ai_generated'].includes(q.review_status),409,'Verify this question before adding it to a CBT.');
    requireValue(target!==q.cbt_id,400,'The question is already in that destination.');
    if(target!==null){
      const cbt=(await db.query('select id from private.cbts where id=$1 and deleted_at is null',[target])).rows[0];requireValue(cbt,404,'Destination test not found.');
      const count=Number((await db.query('select count(*)::int n from private.questions where cbt_id=$1 and deleted_at is null',[target])).rows[0].n);
      requireValue(count<250||swapId,409,'This CBT already has 250 questions. Choose a question to swap out.');
    }
    if(swapId){requireValue(swapId!==id&&target!==null&&swap&&swap.cbt_id===target&&['verified','ai_generated'].includes(swap.review_status),400,'Choose a valid question from the destination test to swap.');await db.query('update private.questions set cbt_id=$2 where id=$1',[swapId,q.cbt_id]);}
    await db.query('update private.questions set cbt_id=$2 where id=$1',[id,target]);
    await audit(db,'move_question',{id,from:q.cbt_id,to:target,swap_id:swapId});
    return {moved:1,swapped:swapId?1:0,warning:'Affected tests are unpublished. Check that each has 250 verified questions and no duplicates before publishing.'};
  });
}
async function courseWeights(db:Queryable){
  const rows=(await db.query(`select course,count(*)::int n from private.questions where deleted_at is null and review_status in ('verified','ai_generated') group by course`)).rows;
  const total=rows.reduce((n,r)=>n+r.n,0);return mergeCourseCounts(Object.fromEntries(rows.map(r=>[r.course,r.n/total])));
}
export async function listAdminCbts():Promise<AdminCbt[]> {
  const db=database();const cbts=(await db.query('select * from private.cbts order by id')).rows;
  // Course balance, publication readiness and global weights share one scan.
  const aggregates=(await db.query(`select cbt_id,course,grouping(course)::int is_total,count(*)::int n,
    count(*) filter(where review_status='verified')::int verified,
    count(*) filter(where review_status in ('verified','ai_generated'))::int eligible,
    greatest(count(*)-count(distinct id),count(*)-count(distinct stem_hash),count(*)-count(distinct content_hash))::int duplicates
    from private.questions where deleted_at is null group by grouping sets ((cbt_id,course),(cbt_id))`)).rows;
  const grouped=aggregates.filter(r=>r.is_total===0),readiness=aggregates.filter(r=>r.is_total===1);
  const eligible=grouped.reduce((sum,r)=>sum+r.eligible,0),weights:Record<string,number>={};
  for(const r of grouped){const course=canonicalCourse(r.course);weights[course]=(weights[course]||0)+(eligible?r.eligible/eligible:0);}
  return cbts.map(c=>{
    const target=mergeCourseCounts(Object.keys(c.course_weights).length?c.course_weights:weights);
    const balance=COURSES.map(course=>{const ideal=250*Number(target[course]||0),minimum=Math.max(1,Math.floor(ideal+1e-9)),maximum=Math.max(1,Math.ceil(ideal-1e-9));const actual=grouped.filter(x=>x.cbt_id===c.id&&canonicalCourse(x.course)===course).reduce((sum,x)=>sum+Number(x.n),0);return {course,actual,minimum,maximum,balanced:actual>=minimum&&actual<=maximum};});
    const ready=readiness.find(r=>r.cbt_id===c.id);const question_count=ready?.n||0,verified_count=ready?.verified||0,duplicate_count=ready?.duplicates||0;
    return {id:c.id,title:c.title,duration_minutes:c.duration_minutes,pass_mark:c.pass_mark,published:c.published,deleted_at:c.deleted_at,revision:c.revision,question_count,verified_count,duplicate_count,balance,can_publish:!c.deleted_at&&question_count===250&&verified_count===250&&duplicate_count===0};
  });
}
export async function saveCbt(id:number|null,revision:number|null,input:{title:string;duration_minutes:number|null;pass_mark:number;published:boolean}){
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');
    if(id===null){const weights=await courseWeights(db);const row=(await db.query('insert into private.cbts(title,duration_minutes,pass_mark,published,course_weights) values($1,$2,$3,false,$4) returning id',[input.title,input.duration_minutes,input.pass_mark,JSON.stringify(weights)])).rows[0];await audit(db,'create_cbt',{id:row.id});return {id:row.id,published:false};}
    const c=(await db.query('select * from private.cbts where id=$1 and deleted_at is null for update',[id])).rows[0];requireValue(c&&c.revision===revision,409,'This CBT changed. Reload its settings.');
    try{await db.query('update private.cbts set title=$2,duration_minutes=$3,pass_mark=$4,published=$5 where id=$1',[id,input.title,input.duration_minutes,input.pass_mark,input.published]);}
    catch(e){if((e as {code?:string}).code==='P0001')throw new ApiError(409,'Publication requires exactly 250 questions, all verified, with no duplicates. Course balance is advisory only.');throw e;}
    await audit(db,'update_cbt',{id,...input});return {id,published:input.published};
  });
}
export async function deleteOrRestoreCbt(id:number,revision:number,restore=false){
  return transaction(async db=>{
    await db.query('select pg_advisory_xact_lock(703250)');const c=(await db.query('select * from private.cbts where id=$1 for update',[id])).rows[0];
    requireValue(c&&c.revision===revision,409,'This CBT changed. Reload its settings.');requireValue(restore?Boolean(c.deleted_at):!c.deleted_at,409,'This CBT is already in the requested state.');
    if(!restore)await db.query('update private.questions set cbt_id=null where cbt_id=$1',[id]);
    await db.query(`update private.cbts set published=false,deleted_at=${restore?'null':'now()'} where id=$1`,[id]);
    await audit(db,restore?'restore_cbt':'delete_cbt',{id});return {id,restored:restore,questions_preserved:true,attempt_history_preserved:true};
  });
}
export async function dashboard():Promise<AdminStats>{
  const db=database();
  const q=(await db.query(`select count(*) filter(where deleted_at is null)::int questions,count(*) filter(where deleted_at is null and review_status in ('verified','ai_generated'))::int eligible,count(*) filter(where deleted_at is null and review_status in ('uncertain','needs_review'))::int needs_review,count(*) filter(where deleted_at is null and cbt_id is null and review_status in ('verified','ai_generated'))::int pool,count(*) filter(where deleted_at is not null)::int deleted from private.questions`)).rows[0];
  const c=(await db.query('select count(*) filter(where deleted_at is null)::int cbts,count(*) filter(where published and deleted_at is null)::int published from private.cbts')).rows[0];
  const per_cbt=(await db.query(`select c.id,c.title,count(a.id)::int attempts,count(a.id) filter(where a.status='submitted')::int completed,round(avg(a.percentage) filter(where a.status='submitted'),1)::float8 average from private.cbts c left join private.attempts a on a.cbt_id=c.id group by c.id order by c.id`)).rows;
  const a={attempts:per_cbt.reduce((n,c)=>n+c.attempts,0),completed:per_cbt.reduce((n,c)=>n+c.completed,0)};
  // Rank narrow counters first; do not group and compare large question text for every snapshot.
  const missed=(await db.query(`with ranked as (
    select i.question_id,count(*)::int seen,count(*) filter(where i.is_correct=false)::int missed,count(*) filter(where i.selected_token is null)::int skipped
    from private.attempt_items i join private.attempts a on a.id=i.attempt_id where a.status='submitted'
    group by i.question_id having count(*) filter(where i.is_correct=false)>0
    order by (count(*) filter(where i.is_correct=false))::numeric/count(*) desc,count(*) desc,i.question_id limit 10
  ) select r.question_id,coalesce(q.text,(select min(i.text) from private.attempt_items i join private.attempts a on a.id=i.attempt_id where i.question_id=r.question_id and a.status='submitted')) text,r.seen,r.missed,r.skipped
    from ranked r left join private.questions q on q.id=r.question_id
    order by r.missed::numeric/r.seen desc,r.seen desc,r.question_id`)).rows;
  return {totals:{...q,...c,...a},per_cbt,missed};
}
export async function adminAudit(page:number){return {events:(await database().query('select id,action,details,created_at from private.admin_audit order by id desc limit 50 offset $1',[(page-1)*50])).rows,page};}
export async function importReviewQueue(page:number){return {records:(await database().query('select id,source_id,reason,payload,created_at from private.import_reviews order by id desc limit 25 offset $1',[(page-1)*25])).rows,page};}
