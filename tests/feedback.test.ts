import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {Pool,type PoolClient} from 'pg';
import {feedbackInput,submitFeedback,listFeedback,updateFeedback} from '../src/lib/server/feedback';
import {listQuestions} from '../src/lib/server/admin-management';
import {POST} from '../src/app/api/feedback/route';
import {PATCH} from '../src/app/api/admin/feedback/route';
const base={type:'bug',message:'A useful example message',contact:'',name:'',website:'',page:'/',device_type:'phone',browser:'Example browser'};
const rejectsStatus=(p:Promise<unknown>,status:number)=>assert.rejects(p,(e:unknown)=>(e as {status:number}).status===status);
test('feedback caps, honeypot and same-origin checks fail safely without database calls',async()=>{
 assert.equal(feedbackInput({...base,website:'spam'}),null);
 for(const extra of [{message:''},{message:'a'.repeat(1001)},{contact:'a'.repeat(201)},{name:'a'.repeat(81)},{browser:'a'.repeat(301)},{type:'invalid'},{device_type:'bad'},{page:'https://evil.test'},{page:'/admin'}])assert.throws(()=>feedbackInput({...base,...extra}));
 const original=process.env.APP_ORIGIN;process.env.APP_ORIGIN='https://practice.example';
 const query=mock.method(Pool.prototype,'query',async()=>{throw new Error('Must not query');}),connect=mock.method(Pool.prototype,'connect',async()=>{throw new Error('Must not connect');});
 try{
  const request=(input:unknown,origin='https://practice.example')=>new Request('https://practice.example/api/feedback',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(input)});
  assert.equal((await POST(request(base,'https://evil.test'))).status,403);
  assert.equal((await POST(request({...base,website:'bot'}))).status,200);
  assert.equal((await POST(request({...base,message:'x'.repeat(1001)}))).status,400);
  assert.equal((await PATCH(request({ids:[randomUUID()],status:'fixed'},'https://evil.test'))).status,403);
  assert.equal(query.mock.callCount(),0);assert.equal(connect.mock.callCount(),0);
 }finally{query.mock.restore();connect.mock.restore();if(original===undefined)delete process.env.APP_ORIGIN;else process.env.APP_ORIGIN=original;}
});
test('private feedback inbox, per-device rate limit, report ownership and additive migration',async t=>{
 const db=new PGlite();process.env.DATABASE_URL='postgres://isolated-feedback/test';
 const query=async(sql:string,args?:unknown[])=>{const r=await db.query(sql,args);return {rows:r.rows,rowCount:r.affectedRows||r.rows.length};};
 const client={query,release:()=>{}} as unknown as PoolClient;
 const connect=mock.method(Pool.prototype,'connect',async()=>client),poolQuery=mock.method(Pool.prototype,'query',query as never);
 try{
  await db.exec(await readFile('supabase/migrations/001_app.sql','utf8'));await db.exec(await readFile('supabase/migrations/002_admin.sql','utf8'));
  await db.exec("create role anon;create role authenticated;insert into private.cbts(id,title) values(1,'Feedback fixture')");
  const attempt=randomUUID(),active=randomUUID(),item=randomUUID(),correctItem=randomUUID(),source=randomUUID(),owner='a'.repeat(64);
  await db.query("insert into private.questions(id,text,options,correct_answer,explanation,course,source_type,review_status,stem_hash,content_hash) values($1,'Example software fixture', '{\"A\":\"One\",\"B\":\"Two\",\"C\":\"Three\",\"D\":\"Four\"}','A','An example explanation','foundations','mcq','needs_review',$2,$2)",[source,source]);
  await db.query("insert into private.attempts(id,visitor_hash,start_key,cbt_id,title,pass_mark,status) values($1,$3,$1,1,'Submitted fixture',70,'submitted'),($2,$3,$2,1,'Active fixture',70,'in_progress')",[attempt,active,owner]);
  await db.query("insert into private.attempt_items(id,attempt_id,question_id,position,text,options,correct_answer,explanation,option_order,is_correct) values($1,$3,$4,0,'Missed fixture','{}','A','Explanation','[]',false),($2,$3,$5,1,'Correct fixture','{}','A','Explanation','[]',true)",[item,correctItem,attempt,source,randomUUID()]);
  const oldTables=['cbts','questions','attempts','attempt_items'];
  const snapshot=async()=>Promise.all(oldTables.map(async name=>(await db.query(`select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') data from private.${name} t`)).rows));
  const before=await snapshot();
  await db.exec(await readFile('supabase/migrations/005_feedback.sql','utf8'));
  await t.test('new tables have RLS and browser roles cannot read feedback',async()=>{
   const rows=(await db.query<{relrowsecurity:boolean}>("select relrowsecurity from pg_class where oid in ('private.feedback'::regclass,'private.feedback_rate_limits'::regclass)")).rows;
   assert.equal(rows.length,2);assert(rows.every(r=>r.relrowsecurity));
   await db.exec('set role anon');await assert.rejects(db.query('select * from private.feedback'));await db.exec('reset role');
   await db.exec('set role authenticated');await assert.rejects(db.query('select * from private.feedback'));await db.exec('reset role');
  });
  await t.test('home feedback saves metadata privately and defaults to new',async()=>{
   await db.exec('set role nursing_runtime');await submitFeedback(owner,feedbackInput(base)!,'b'.repeat(64));await db.exec('reset role');
   const row=(await listFeedback(new URLSearchParams())).messages[0];assert.equal(row.message,base.message);assert.equal(row.status,'new');assert.equal(row.question_id,null);assert.equal(row.device_type,'phone');assert(!Object.hasOwn(row,'visitor_hash'));
  });
  const report=feedbackInput({...base,type:'wrong_question',page:`/results/${attempt}`,attempt_id:attempt,attempt_item_id:item,reason:'wrong_answer_key'})!;
  await t.test('reports resolve original question IDs only for owned submitted missed items',async()=>{
   await submitFeedback(owner,report,'b'.repeat(64));const row=(await listFeedback(new URLSearchParams({type:'wrong_question'}))).messages[0];assert.equal(row.question_id,source);assert.equal(row.cbt_name,'Submitted fixture');assert.equal(row.reason,'wrong_answer_key');
   await rejectsStatus(submitFeedback('c'.repeat(64),report,'b'.repeat(64)),404);
   await rejectsStatus(submitFeedback(owner,{...report,attempt_id:active,attempt_item_id:null,page:`/attempt/${active}`},'b'.repeat(64)),404);
   await rejectsStatus(submitFeedback(owner,{...report,attempt_item_id:correctItem},'b'.repeat(64)),404);
   await rejectsStatus(submitFeedback(owner,{...report,attempt_item_id:randomUUID()},'b'.repeat(64)),404);
   assert.equal((await listQuestions(new URLSearchParams({question:source}))).questions[0].id,source);
  });
  await t.test('five-per-hour device cap cannot be bypassed by a different network',async()=>{
   for(let i=0;i<3;i++)await submitFeedback(owner,feedbackInput(base)!,'d'.repeat(64));
   await rejectsStatus(submitFeedback(owner,feedbackInput(base)!,'e'.repeat(64)),429);
   assert.equal((await listFeedback(new URLSearchParams())).total,5);
   await submitFeedback('f'.repeat(64),feedbackInput(base)!,'d'.repeat(64));
  });
  await t.test('filters, paging and bulk seen/fixed affect only feedback rows',async()=>{
   const found=await listFeedback(new URLSearchParams({type:'wrong_question',status:'new'}));assert.equal(found.total,1);
   assert.equal((await updateFeedback({ids:[found.messages[0].id],status:'seen'})).updated,1);
   assert.equal((await listFeedback(new URLSearchParams({status:'seen'}))).total,1);
   await updateFeedback({ids:[found.messages[0].id],status:'fixed'});assert.equal((await listFeedback(new URLSearchParams({status:'fixed'}))).total,1);
   assert.equal((await listFeedback(new URLSearchParams({page:'2'}))).messages.length,0);
   await rejectsStatus(updateFeedback({ids:[found.messages[0].id],status:'verified'}),400);
   await rejectsStatus(updateFeedback({ids:[],status:'seen'}),400);
   await rejectsStatus(listFeedback(new URLSearchParams({type:"' OR true --"})),400);
   assert.deepEqual(await snapshot(),before);
  });
 }finally{connect.mock.restore();poolQuery.mock.restore();delete process.env.DATABASE_URL;await db.close();}
});
