import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { Pool,type PoolClient } from 'pg';
import { seedBank,readSeed } from '../tools/app/seed-bank';
import { startAttempt,attemptOperation } from '../src/lib/server/attempts';
import { bulkImport,markVerified,allocateFutureCbts,allocateRandomVerifiedCbts } from '../src/lib/server/admin-bank';
import { COURSES } from '../src/lib/courses';
import type { QuestionImport } from '../src/lib/types';
test('attempt and admin services run against real Postgres transactions',async t=>{
  const db=new PGlite();process.env.DATABASE_URL='postgres://isolated-test/isolated';
  const query=async(text:string,values?:unknown[])=>{const r=await db.query(text,values);return {rows:r.rows,rowCount:r.rows.length||r.affectedRows};};
  const adapter={query,release:()=>{}} as unknown as PoolClient;
  const connectMock=mock.method(Pool.prototype,'connect',async()=>adapter);
  const queryMock=mock.method(Pool.prototype,'query',query as never);
  try{
    await db.exec(await readFile('supabase/migrations/001_app.sql','utf8'));await db.exec(await readFile('supabase/migrations/002_admin.sql','utf8'));await db.exec('BEGIN');await seedBank(adapter);await db.exec('COMMIT');
    const owner='a'.repeat(64),startKey=randomUUID();let id='';
    await t.test('start is idempotent and question membership is unique',async()=>{id=(await startAttempt(owner,1,startKey,'Test taker')).id;assert.equal((await startAttempt(owner,1,startKey,'Changed name')).id,id);const count=await db.query<{n:number}>('select count(*)::int n from private.attempt_items where attempt_id=$1',[id]);assert.equal(count.rows[0].n,250);});
    await t.test('another browser cannot access an attempt',async()=>{await assert.rejects(attemptOperation('b'.repeat(64),id,'read'),(e:unknown)=>(e as {status:number}).status===404);});
    await t.test('saving increments revision and rejects stale updates',async()=>{const view=await attemptOperation(owner,id,'read');const q=view.questions[0];const result=await attemptOperation(owner,id,'save',{revision:0,answers:{[q.id]:q.options[0].id}});assert.equal(result.revision,1);await assert.rejects(attemptOperation(owner,id,'save',{revision:0,answers:{[q.id]:null}}),(e:unknown)=>(e as {status:number}).status===409);});
    await t.test('submission grades snapshots server-side and is idempotent',async()=>{const rows=await db.query<{id:string;correct_answer:string;option_order:{id:string;key:string}[]}>('select id,correct_answer,option_order from private.attempt_items where attempt_id=$1',[id]);const answers=Object.fromEntries(rows.rows.map(q=>[q.id,q.option_order.find(o=>o.key===q.correct_answer)!.id]));const result=await attemptOperation(owner,id,'submit',{revision:1,answers});assert.equal(result.status,'submitted');assert.deepEqual(result.questions,[]);const score=await db.query<{score_correct:number;passed:boolean}>('select score_correct,passed from private.attempts where id=$1',[id]);assert.equal(score.rows[0].score_correct,250);assert.equal(score.rows[0].passed,true);assert.equal((await attemptOperation(owner,id,'submit',{revision:0,answers:{}})).status,'submitted');});
    await t.test('a fresh start creates independent shuffled snapshots and a new server timer without altering earlier results',async()=>{
      const earlier=(await db.query('select * from private.attempts where id=$1',[id])).rows;
      const oldItems=(await db.query<{question_id:string}>('select * from private.attempt_items where attempt_id=$1 order by position',[id])).rows;
      const fresh=(await startAttempt(owner,1,randomUUID(),'New attempt')).id;assert.notEqual(fresh,id);
      const next=(await db.query<{started_at:Date;deadline_at:Date;status:string}>('select started_at,deadline_at,status from private.attempts where id=$1',[fresh])).rows[0];
      assert.equal(next.status,'in_progress');assert.equal(next.deadline_at.getTime()-next.started_at.getTime(),120*60000);
      const newItems=(await db.query<{question_id:string;selected_token:string|null}>('select * from private.attempt_items where attempt_id=$1 order by position',[fresh])).rows;
      assert.equal(newItems.length,250);assert(newItems.every(q=>q.selected_token===null));
      assert.notDeepEqual(newItems.map(q=>q.question_id),oldItems.map(q=>q.question_id));
      assert.deepEqual((await db.query('select * from private.attempts where id=$1',[id])).rows,earlier);
      assert.deepEqual((await db.query('select * from private.attempt_items where attempt_id=$1 order by position',[id])).rows,oldItems);
      const before=(await db.query('select * from private.attempts where id=$1',[fresh])).rows;
      const over=(await startAttempt(owner,1,randomUUID(),'Start over')).id;assert.notEqual(over,fresh);
      assert.deepEqual((await db.query('select * from private.attempts where id=$1',[fresh])).rows,before);
    });
    await t.test('expired attempts ignore late answers and cannot reset their deadline',async()=>{const second=(await startAttempt(owner,2,randomUUID(),'')).id;const view=await attemptOperation(owner,second,'read');await db.query("update private.attempts set deadline_at=clock_timestamp()-interval '1 second' where id=$1",[second]);const result=await attemptOperation(owner,second,'save',{revision:0,answers:{[view.questions[0].id]:view.questions[0].options[0].id}});assert.equal(result.status,'submitted');assert.equal(result.submission_reason,'time_limit');const score=await db.query<{score_correct:number}>('select score_correct from private.attempts where id=$1',[second]);assert.equal(score.rows[0].score_correct,0);});
    const source=(await readSeed()).all[0];let imported:QuestionImport;
    await t.test('imports cannot overwrite keys or trust uploaded verified status',async()=>{const duplicate=await bulkImport([source]);assert.equal(duplicate.duplicates,1);const conflict=await bulkImport([{...source,correct_answer:source.correct_answer==='A'?'B':'A'}]);assert.equal(conflict.conflicts,1);imported={...source,id:randomUUID(),text:'A unique software fixture with four distinct example responses for import validation.',review_status:'verified',cbt_id:999};const result=await bulkImport([imported]);assert.equal(result.imported,1);const saved=await db.query<{review_status:string;cbt_id:number|null}>('select review_status,cbt_id from private.questions where id=$1',[imported.id]);assert.equal(saved.rows[0].review_status,'needs_review');assert.equal(saved.rows[0].cbt_id,null);});
    await t.test('verification promotes reviewed pool items without moving existing CBTs',async()=>{const result=await markVerified([imported.id],'Reviewed in an isolated software test',true);assert.equal(result.verified,1);const plan=await allocateFutureCbts(1);assert.equal(plan.created.length,0);assert(plan.course_shortages.length>0);});
    await t.test('balanced verified imports create one250-item all-course draft CBT without duplicates',async()=>{
      const bank=(await readSeed()).all;const additions=COURSES.flatMap((course,index)=>Array.from({length:20},(_,n)=>({...bank.find(q=>q.course===course)!,id:randomUUID(),text:`Software fixture ${index+1} scenario ${n+1}: ${randomUUID()} choose the corresponding response.`,course,cbt_id:null,review_status:'uncertain' as const})));
      for(let offset=0;offset<additions.length;offset+=200){const chunk=additions.slice(offset,offset+200);await bulkImport(chunk);await markVerified(chunk.map(q=>q.id),'All fixture answers reviewed for software verification only',true);}
      const plan=await allocateFutureCbts(1);assert.equal(plan.created.length,1);assert.equal(plan.created[0].questions,250);assert.equal(Object.keys(plan.created[0].per_course as object).length,COURSES.length);
      const letters=await db.query<{n:number}>("select count(*)::int n from private.questions where cbt_id=$1 group by correct_answer",[plan.created[0].id]);assert.equal(letters.rows.length,4);assert(letters.rows.every(r=>r.n===62||r.n===63));
      const published=await db.query<{published:boolean}>('select published from private.cbts where id=$1',[plan.created[0].id]);assert.equal(published.rows[0].published,false);
      const initial=await db.query<{n:number}>('select count(*)::int n from private.questions where cbt_id between1and10'.replace('between1and10','between 1 and 10'));assert.equal(initial.rows[0].n,2500);
      const duplicates=await db.query<{n:number}>('select count(*)::int n from (select id from private.questions group by id having count(*)>1) x');assert.equal(duplicates.rows[0].n,0);
    });
    await t.test('random allocation uses verified pool only, preserves existing tests and leaves the incomplete remainder',async()=>{
      const beforeCbts=(await db.query('select * from private.cbts order by id')).rows;
      const beforeAssigned=(await db.query('select * from private.questions where cbt_id is not null order by id')).rows;
      const additions=Array.from({length:501},(_,n)=>({...source,id:randomUUID(),text:`Random allocation software fixture ${n}: ${randomUUID()}`,course:'medical-surgical' as const,review_status:'needs_review' as const,cbt_id:null}));
      for(let i=0;i<additions.length;i+=250){const chunk=additions.slice(i,i+250);await bulkImport(chunk);await markVerified(chunk.map(q=>q.id),'Isolated allocation fixture',true);}
      const before=(await db.query<{n:number}>("select count(*)::int n from private.questions where review_status='verified' and cbt_id is null and deleted_at is null")).rows[0].n;
      const excluded=(await db.query("select id,cbt_id from private.questions where review_status<>'verified' order by id")).rows;
      const result=await allocateRandomVerifiedCbts(1);assert.equal(result.created.length,1);assert.equal(result.remaining_pool,before-250);
      for(const c of result.created){const rows=(await db.query<{n:number;eligible:boolean}>("select count(*)::int n,bool_and(review_status='verified') eligible from private.questions where cbt_id=$1",[c.id])).rows;assert.equal(rows[0].n,250);assert.equal(rows[0].eligible,true);}
      assert.deepEqual((await db.query('select * from private.cbts where id=any($1::int[]) order by id',[beforeCbts.map(c=>(c as {id:number}).id)])).rows,beforeCbts);
      assert.deepEqual((await db.query('select * from private.questions where id=any($1::uuid[]) order by id',[beforeAssigned.map(q=>(q as {id:string}).id)])).rows,beforeAssigned);
      assert.deepEqual((await db.query("select id,cbt_id from private.questions where review_status<>'verified' order by id")).rows,excluded);
      assert(result.created.every(c=>c.id>10));const rest=await allocateRandomVerifiedCbts();assert.equal(rest.created.length,Math.floor(result.remaining_pool/250));assert.equal(rest.remaining_pool,before%250);assert.equal((await allocateRandomVerifiedCbts()).created.length,0);
    });
  }finally{connectMock.mock.restore();queryMock.mock.restore();delete process.env.DATABASE_URL;await db.close();}
});
