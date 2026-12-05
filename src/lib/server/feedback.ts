import 'server-only';
import {randomUUID} from 'node:crypto';
import {database,transaction} from './db';
import {requireValue} from './errors';
import {integer,uuid} from './admin-query';
import {feedbackTypes,feedbackStatuses,reportReasons} from '../feedback';
function text(value:unknown,max:number,label:string,required=false){
 requireValue(typeof value==='string'&&value.length<=max,400,`${label} must be ${max} characters or fewer.`);
 const clean=(value as string).trim();requireValue(!required||clean.length>0,400,`${label} is required.`);return clean;
}
export function feedbackInput(b:Record<string,unknown>){
 const honeypot=text(b.website??'',200,'Website');if(honeypot)return null;
 requireValue(feedbackTypes.includes(b.type as never),400,'Choose a feedback type.');
 const message=text(b.message,1000,'Message',true),contact=text(b.contact??'',200,'Contact'),name=text(b.name??'',80,'Name');
 const page=text(b.page,200,'Page',true),browser=text(b.browser??'',300,'Browser');
 requireValue(/^\/(?:results\/[a-f0-9-]{36}|attempt\/[a-f0-9-]{36})?$/i.test(page),400,'Invalid page.');
 requireValue(['phone','tablet','desktop','unknown'].includes(b.device_type as string),400,'Invalid device type.');
 requireValue(b.attempt_id==null||uuid(b.attempt_id),400,'Invalid attempt.');requireValue(b.attempt_item_id==null||uuid(b.attempt_item_id),400,'Invalid question.');
 requireValue(b.attempt_item_id==null||b.attempt_id&&b.type==='wrong_question'&&reportReasons.includes(b.reason as never),400,'Choose a question report reason.');
 requireValue(page==='/'?!b.attempt_id:!!b.attempt_id&&page.endsWith(`/${b.attempt_id}`),400,'Feedback page does not match its attempt.');
 return {type:b.type as string,message,contact,name,page,browser,device_type:b.device_type as string,attempt_id:(b.attempt_id??null) as string|null,attempt_item_id:(b.attempt_item_id??null) as string|null,reason:b.attempt_item_id?b.reason as string:null};
}
export async function submitFeedback(owner:string,input:NonNullable<ReturnType<typeof feedbackInput>>,ipHash:string){
 // This transaction runs only after Send, never while rendering a page or taking a test.
 return transaction(async db=>{
  const window=Math.floor(Date.now()/3600000);
  const limits=await db.query<{subject:string;count:number}>(`insert into private.feedback_rate_limits(subject,window_start,count) values($1,$3,1),($2,$3,1) on conflict(subject,window_start) do update set count=private.feedback_rate_limits.count+1 returning subject,count`,[`device:${owner}`,`network:${ipHash}`,window]);
  requireValue(limits.rows.every(r=>r.count<=(r.subject.startsWith('device:')?5:30)),429,'Too many messages. Please try again in an hour.');
  let title='',question:string|null=null;
  if(input.attempt_id){
   const row=(await db.query<{title:string;question_id:string|null}>(`select a.title,i.question_id from private.attempts a left join private.attempt_items i on i.attempt_id=a.id and i.id=$3 and i.is_correct=false where a.id=$1 and a.visitor_hash=$2 and a.status='submitted'`,[input.attempt_id,owner,input.attempt_item_id])).rows[0];
   requireValue(row&&(!input.attempt_item_id||row.question_id),404,'Submitted result or reviewed question not found in this browser.');title=row.title;question=row.question_id;
  }
  await db.query(`insert into private.feedback(id,type,message,contact,name,page,cbt_name,device_type,browser,visitor_hash,attempt_id,attempt_item_id,question_id,reason) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,[randomUUID(),input.type,input.message,input.contact,input.name,input.page,title,input.device_type,input.browser,owner,input.attempt_id,input.attempt_item_id,question,input.reason]);
  return {ok:true};
 });
}
export async function listFeedback(params:URLSearchParams){
 const type=params.get('type')||'',status=params.get('status')||'';requireValue(!type||feedbackTypes.includes(type as never),400,'Invalid type.');requireValue(!status||feedbackStatuses.includes(status as never),400,'Invalid status.');
 const page=integer(params.get('page')||1,1,100000,'page');
 const where='($1::text=\'\' or type=$1) and ($2::text=\'\' or status=$2)';
 const total=(await database().query(`select count(*)::int total from private.feedback where ${where}`,[type,status])).rows[0].total;
 const messages=(await database().query(`select id,type,message,contact,name,page,cbt_name,device_type,browser,question_id,reason,status,created_at from private.feedback where ${where} order by created_at desc,id limit 25 offset $3`,[type,status,(page-1)*25])).rows;
 return {messages,total};
}
export async function updateFeedback(b:Record<string,unknown>){
 requireValue(Array.isArray(b.ids)&&b.ids.length>0&&b.ids.length<=100&&b.ids.every(uuid),400,'Select 1 to 100 messages.');
 requireValue(b.status==='seen'||b.status==='fixed',400,'Choose seen or fixed.');
 const r=await database().query('update private.feedback set status=$2,updated_at=now() where id=any($1::uuid[]) returning id',[b.ids,b.status]);return {updated:r.rowCount};
}
