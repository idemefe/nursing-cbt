import {COURSES} from '../../src/lib/courses';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { validateQuestion,stemHash,contentHash } from '../../src/lib/server/question-rules';
import type { QuestionImport } from '../../src/lib/types';
export async function readSeed(directory='data/private/app') {
  const tests:QuestionImport[][]=[];
  for(let i=1;i<=10;i++){
    const qs=(JSON.parse(await readFile(`${directory}/cbt-${String(i).padStart(2,'0')}.json`,'utf8')) as unknown[]).map(validateQuestion);
    if(qs.length!==250||new Set(qs.map(q=>q.course)).size!==COURSES.length||qs.some(q=>q.cbt_id!==i||['uncertain','needs_review'].includes(q.review_status)))throw new Error(`CBT ${i} failed seed validation`);tests.push(qs);
  }
  const reserve=(JSON.parse(await readFile(`${directory}/unallocated-remainder.json`,'utf8')) as unknown[]).map(validateQuestion);
  if(reserve.some(q=>q.cbt_id!==null||['uncertain','needs_review'].includes(q.review_status)))throw new Error('Ineligible reserve');
  const all=[...tests.flat(),...reserve];if(new Set(all.map(q=>q.id)).size!==all.length||new Set(all.map(stemHash)).size!==all.length)throw new Error('Duplicate seed question');
  return {tests,reserve,all};
}
export async function seedBank(db:PoolClient,directory?:string){
  const {tests,reserve,all}=await readSeed(directory);
  await db.query('select pg_advisory_xact_lock(703250)');
  const count=Number((await db.query('select count(*) n from private.questions')).rows[0].n);
  if(count){
    const existing=(await db.query('select id,content_hash from private.questions where id=any($1::uuid[])',[all.map(q=>q.id)])).rows;
    if(existing.length!==all.length||existing.some(x=>contentHash(all.find(q=>q.id===x.id)!)!==x.content_hash))throw new Error('Existing bank differs; seed will not overwrite admin changes.');
    return {already_seeded:true,questions:all.length};
  }
  for(let i=1;i<=tests.length;i++)await db.query('insert into private.cbts(id,title) values($1,$2)',[i,`CBT ${i}`]);
  const records=all.map(q=>({...q,stem_hash:stemHash(q),content_hash:contentHash(q)}));
  await db.query(`insert into private.questions(id,text,options,correct_answer,explanation,course,source_type,review_status,cbt_id,stem_hash,content_hash) select id,text,options,correct_answer,explanation,course,source_type,review_status,cbt_id,stem_hash,content_hash from jsonb_to_recordset($1::jsonb) as x(id uuid,text text,options jsonb,correct_answer text,explanation text,course text,source_type text,review_status text,cbt_id int,stem_hash text,content_hash text)`,[JSON.stringify(records)]);
  await db.query('update private.cbts set published=true where id between1and10'.replace('between1and10','between 1 and 10'));
  await db.query("select setval(pg_get_serial_sequence('private.cbts','id'),10,true)");
  await db.query('insert into private.admin_audit(action,details) values($1,$2)',['initial_seed',JSON.stringify({cbts:10,questions:2500,reserve:reserve.length,source_hash:createHash('sha256').update(JSON.stringify(all)).digest('hex')})]);
  return {already_seeded:false,cbts:10,questions:2500,reserve:reserve.length};
}
