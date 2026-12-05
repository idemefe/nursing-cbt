import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {Pool,type PoolClient} from 'pg';
import {startAttempt,attemptOperation} from '../src/lib/server/attempts';
import {getResults} from '../src/lib/server/results';
import {dashboard,listAdminCbts} from '../src/lib/server/admin-management';
import {mergeAttemptState} from '../src/lib/attempt-state';
test('usage optimisations preserve attempt semantics and admin totals',async t=>{
 const db=new PGlite();process.env.DATABASE_URL='postgres://isolated-usage/test';
 const calls:{sql:string;rows:number}[]=[];
 const query=async(sql:string,args?:unknown[])=>{const r=await db.query(sql,args);calls.push({sql,rows:r.affectedRows||r.rows.length});return {rows:r.rows,rowCount:r.rows.length||r.affectedRows};};
 const adapter={query,release:()=>{}} as unknown as PoolClient;
 const connect=mock.method(Pool.prototype,'connect',async()=>adapter),poolQuery=mock.method(Pool.prototype,'query',query as never);
 try{
  for(const f of ['001_app.sql','002_admin.sql','003_publication_readiness.sql','004_usage_indexes.sql'])await db.exec(await readFile(`supabase/migrations/${f}`,'utf8'));
  await db.exec("insert into private.cbts(id,title) values(1,'Usage fixture')");
  const fixtures=Array.from({length:250},(_,i)=>({id:randomUUID(),text:`Software fixture ${i}: choose one.`,options:{A:'Alpha',B:'Beta',C:'Gamma',D:'Delta'},stem_hash:randomUUID(),content_hash:randomUUID()}));
  await db.query(`insert into private.questions(id,text,options,correct_answer,explanation,course,source_type,review_status,cbt_id,stem_hash,content_hash) select id,text,options,'A','Alpha is the fixture answer.','foundations','mcq','verified',1,stem_hash,content_hash from jsonb_to_recordset($1::jsonb) as x(id uuid,text text,options jsonb,stem_hash text,content_hash text)`,[JSON.stringify(fixtures)]);
  await db.exec('update private.cbts set published=true');
  const owner='f'.repeat(64),id=(await startAttempt(owner,1,randomUUID(),'')).id;
  let view=await attemptOperation(owner,id,'read');const original=structuredClone(view.questions);
  const items=(await db.query<{id:string;correct_answer:string;option_order:{id:string;key:string}[]}>('select id,correct_answer,option_order from private.attempt_items where attempt_id=$1 order by position',[id])).rows;
  const answers=Object.fromEntries(items.slice(0,3).map(q=>[q.id,q.option_order.find(o=>o.key===q.correct_answer)!.id]));
  await t.test('unchanged poll does not load items; batch save is one SQL update and reveals no keys',async()=>{
   let offset=calls.length;const state=await attemptOperation(owner,id,'read',undefined,true,0);
   assert.deepEqual(mergeAttemptState(view,state).questions,view.questions);assert(!calls.slice(offset).some(c=>c.sql.includes('private.attempt_items')));
   offset=calls.length;const saved=await attemptOperation(owner,id,'save',{revision:0,answers},true);
   assert.equal(calls.slice(offset).filter(c=>c.sql.startsWith('update private.attempt_items')).length,1);
   assert(!calls.slice(offset).some(c=>c.sql.includes('select * from private.attempt_items')));
   for(const secret of ['correct_answer','explanation','option_order','"key"'])assert(!JSON.stringify(saved).includes(secret));
   view=mergeAttemptState(view,saved);assert.equal(view.questions[0].selected,answers[view.questions[0].id]);assert.deepEqual(view.questions.map(q=>q.options),original.map(q=>q.options));
  });
  await t.test('identical saves skip item rewrites while maintaining revisions',async()=>{
   const offset=calls.length;const saved=await attemptOperation(owner,id,'save',{revision:1,answers},true);assert.equal(saved.revision,2);
   assert.equal(calls.slice(offset).find(c=>c.sql.startsWith('update private.attempt_items'))!.rows,0);view=mergeAttemptState(view,saved);
  });
  await t.test('wrong owner, invalid tokens, stale revision and pre-submit results remain blocked',async()=>{
   await assert.rejects(attemptOperation('x'.repeat(64),id,'read',undefined,true,2),(e:any)=>e.status===404);
   await assert.rejects(attemptOperation(owner,id,'save',{revision:0,answers},true),(e:any)=>e.status===409);
   await assert.rejects(attemptOperation(owner,id,'save',{revision:2,answers:{[items[0].id]:randomUUID()}},true),(e:any)=>e.status===400);
   await assert.rejects(attemptOperation(owner,id,'save',{revision:2,answers:{[randomUUID()]:null}},true),(e:any)=>e.status===400);
   await assert.rejects(getResults(owner,id),(e:any)=>e.status===409);
  });
  await t.test('reconnect restores all selections and clear is preserved',async()=>{
   const state=await attemptOperation(owner,id,'read',undefined,true,0);assert.equal(Object.keys(state.selections||{}).length,250);assert.equal(state.selections_complete,true);
   assert.deepEqual(mergeAttemptState({...view,questions:original},state).questions,view.questions);
   view=mergeAttemptState(view,await attemptOperation(owner,id,'save',{revision:2,answers:{[items[0].id]:null}},true));assert.equal(view.questions[0].selected,null);
  });
  await t.test('expiry ignores late answers and results do not reload snapshots',async()=>{
   await db.query("update private.attempts set deadline_at=clock_timestamp()-interval '1 second' where id=$1",[id]);
   const result=await attemptOperation(owner,id,'save',{revision:3,answers},true);assert.equal(result.status,'submitted');assert.equal(result.submission_reason,'time_limit');
   const offset=calls.length;const score=await getResults(owner,id);assert.equal(score.correct,2);assert.equal(score.skipped,248);assert.equal(score.questions.length,10);
   assert(!calls.slice(offset).some(c=>c.sql.includes('select * from private.attempt_items')));
   assert.equal((await attemptOperation(owner,id,'submit',{revision:0,answers:{}},true)).revision,result.revision);
  });
  await t.test('full score and balanced answer positions are unchanged',async()=>{
   const next=(await startAttempt(owner,1,randomUUID(),'')).id;
   const all=(await db.query<{id:string;correct_answer:string;option_order:{id:string;key:string}[]}>('select id,correct_answer,option_order from private.attempt_items where attempt_id=$1',[next])).rows;
   const positions=[0,0,0,0];for(const q of all)positions[q.option_order.findIndex(o=>o.key===q.correct_answer)]++;assert(positions.every(n=>n===62||n===63));
   await attemptOperation(owner,next,'submit',{revision:0,answers:Object.fromEntries(all.map(q=>[q.id,q.option_order.find(o=>o.key===q.correct_answer)!.id]))},true);
   const score=await getResults(owner,next);assert.equal(score.correct,250);assert.equal(score.percentage,100);assert.equal(score.passed,true);
  });
  await t.test('admin counts and heavy missed-question ranking exactly match original query',async()=>{
   const cbts=await listAdminCbts();assert.equal(cbts[0].question_count,250);assert.equal(cbts[0].verified_count,250);assert.equal(cbts[0].can_publish,true);assert.equal(cbts[0].balance.find(b=>b.course==='foundations')!.actual,250);
   const stats=await dashboard();assert.equal(stats.totals.completed,2);assert.equal(stats.per_cbt[0].average,50.4);
   const old=(await db.query(`select i.question_id,coalesce(q.text,min(i.text)) text,count(*)::int seen,count(*) filter(where i.is_correct=false)::int missed,count(*) filter(where i.selected_token is null)::int skipped from private.attempt_items i join private.attempts a on a.id=i.attempt_id left join private.questions q on q.id=i.question_id where a.status='submitted' group by i.question_id,q.text having count(*) filter(where i.is_correct=false)>0 order by (count(*) filter(where i.is_correct=false))::numeric/count(*) desc,count(*) desc,i.question_id limit 10`)).rows;assert.deepEqual(stats.missed,old);
  });
 }finally{connect.mock.restore();poolQuery.mock.restore();delete process.env.DATABASE_URL;await db.close();}
});
