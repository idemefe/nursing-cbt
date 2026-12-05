import 'server-only';
import { database } from './db';
import { attemptOperation } from './attempts';
import { requireValue } from './errors';
import type { ResultsView } from '../types';
import type { OptionToken } from './attempt-core';
export async function getResults(owner:string,id:string,page=1):Promise<ResultsView> {
  // This also finalises an expired test before checking the results gate.
  const attempt=await attemptOperation(owner,id,'read',undefined,true);
  requireValue(attempt.status==='submitted',409,'Submit this attempt before viewing its results.');
  const db=database();
  const a=(await db.query(`select id,title,display_name,score_correct,score_total,percentage,passed,pass_mark,submitted_at,submission_reason from private.attempts where id=$1 and visitor_hash=$2 and status='submitted'`,[id,owner])).rows[0];
  requireValue(a,404,'Results not found in this browser.');
  const counts=(await db.query(`select count(*) filter(where is_correct=false)::int review_total,count(*) filter(where selected_token is null)::int skipped from private.attempt_items where attempt_id=$1`,[id])).rows[0];
  const size=10;const total=Number(counts.review_total);requireValue(page===1||(page-1)*size<total,400,'Review page is out of range.');
  const rows=(await db.query(`select id,position,text,option_order,selected_token,correct_answer,explanation from private.attempt_items where attempt_id=$1 and is_correct=false order by position limit $2 offset $3`,[id,size,(page-1)*size])).rows;
  return {id:a.id,title:a.title,display_name:a.display_name,correct:a.score_correct,total:a.score_total,percentage:Number(a.percentage),passed:a.passed,pass_mark:a.pass_mark,wrong:total-Number(counts.skipped),skipped:Number(counts.skipped),submitted_at:new Date(a.submitted_at).toISOString(),submission_reason:a.submission_reason,page,page_size:size,review_total:total,questions:rows.map(row=>{
    const order=row.option_order as OptionToken[];const correct=order.find(o=>o.key===row.correct_answer);requireValue(correct,500,'Saved answer data is incomplete.');
    return {id:row.id,position:row.position+1,text:row.text,options:order.map((o,i)=>({id:o.id,text:o.text,label:'ABCD'[i]})),selected:row.selected_token,correct_option:correct.id,explanation:row.explanation,skipped:row.selected_token===null};
  })};
}
