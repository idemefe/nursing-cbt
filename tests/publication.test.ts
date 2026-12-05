import {COURSES} from '../src/lib/courses';
import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {Pool,type PoolClient} from 'pg';
import {seedBank} from '../tools/app/seed-bank';
import {listAdminCbts,saveCbt} from '../src/lib/server/admin-management';
test('publication requires 250 unique verified questions; course balance is advisory',async t=>{
 const db=new PGlite();process.env.DATABASE_URL='postgres://isolated-test/publication';
 const query=async(text:string,values?:unknown[])=>{const r=await db.query(text,values);return {rows:r.rows,rowCount:r.rows.length||r.affectedRows};};
 const adapter={query,release:()=>{}} as unknown as PoolClient;
 const connect=mock.method(Pool.prototype,'connect',async()=>adapter),poolQuery=mock.method(Pool.prototype,'query',query as never);
 const get=async(id:number)=>(await listAdminCbts()).find(c=>c.id===id)!;
 const publish=async(id:number)=>{const c=await get(id);return saveCbt(id,c.revision,{title:c.title,duration_minutes:c.duration_minutes,pass_mark:c.pass_mark,published:true});};
 const blocked=(id:number)=>assert.rejects(publish(id),(e:unknown)=>(e as {status:number}).status===409);
 try{
  await db.exec(await readFile('supabase/migrations/001_app.sql','utf8'));await db.exec(await readFile('supabase/migrations/002_admin.sql','utf8'));
  await db.exec('BEGIN');await seedBank(adapter);await db.exec('COMMIT');
  const initialCbts=(await db.query('select * from private.cbts order by id')).rows;
  const initialQuestions=(await db.query('select * from private.questions order by id')).rows;
  await db.exec(await readFile('supabase/migrations/003_publication_readiness.sql','utf8'));
  await t.test('migration preserves all existing questions and published CBT rows',async()=>{assert.deepEqual((await db.query('select * from private.cbts order by id')).rows,initialCbts);assert.deepEqual((await db.query('select * from private.questions order by id')).rows,initialQuestions);});
  const id=(await db.query<{id:number}>("insert into private.cbts(title,course_weights) values('One-course draft','{\"pharmacology\":0.8,\"medical-surgical\":0.2}') returning id")).rows[0].id;
  const ids=Array.from({length:251},()=>randomUUID());
  for(let i=0;i<251;i++)await db.query("insert into private.questions(id,text,options,correct_answer,explanation,course,source_type,review_status,cbt_id,stem_hash,content_hash) values($1,$2,'{\"A\":\"First\",\"B\":\"Second\",\"C\":\"Third\",\"D\":\"Fourth\"}','A','An isolated software fixture.','medical-surgical','mcq','verified',$3,$4,$4)",[ids[i],`Publication software fixture ${i}`,i<250?id:null,`unique-fixture-${i}`]);
  await t.test('one course and mismatched course weights do not prevent publication',async()=>{const c=await get(id);assert.equal(c.can_publish,true);assert.equal(c.balance.length,COURSES.length);assert(c.balance.some(b=>!b.balanced));await publish(id);assert.equal((await get(id)).published,true);});
  await t.test('249 or 251 questions are blocked by API readiness and database',async()=>{await db.query('update private.questions set cbt_id=null where id=$1',[ids[0]]);assert.equal((await get(id)).can_publish,false);await blocked(id);await db.query('update private.questions set cbt_id=$1 where id=any($2::uuid[])',[id,[ids[0],ids[250]]]);assert.equal((await get(id)).question_count,251);assert.equal((await get(id)).can_publish,false);await blocked(id);await db.query('update private.questions set cbt_id=null where id=$1',[ids[250]]);});
  await t.test('AI-generated status cannot substitute for verified and downgrades unpublish',async()=>{await publish(id);await db.query("update private.questions set review_status='ai_generated' where id=$1",[ids[0]]);const c=await get(id);assert.equal(c.published,false);assert.equal(c.verified_count,249);assert.equal(c.can_publish,false);await blocked(id);await db.query("update private.questions set review_status='verified' where id=$1",[ids[0]]);});
  await t.test('duplicate content blocks publication even with distinct IDs and stems',async()=>{await db.query('update private.questions set content_hash=$1 where id=$2',['unique-fixture-0',ids[1]]);const c=await get(id);assert.equal(c.duplicate_count,1);assert.equal(c.can_publish,false);await blocked(id);await db.query('update private.questions set content_hash=$1 where id=$2',['unique-fixture-1',ids[1]]);await publish(id);});
  await t.test('all original published tests and their questions remain unchanged',async()=>{assert.deepEqual((await db.query('select * from private.cbts where id between 1 and 10 order by id')).rows,initialCbts);assert.deepEqual((await db.query('select * from private.questions where id=any($1::uuid[]) order by id',[initialQuestions.map(q=>(q as {id:string}).id)])).rows,initialQuestions);});
 }finally{connect.mock.restore();poolQuery.mock.restore();delete process.env.DATABASE_URL;await db.close();}
});
