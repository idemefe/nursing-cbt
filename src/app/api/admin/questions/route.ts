import { body,handle } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/security';
import { listQuestions,saveQuestion } from '@/lib/server/admin-management';
import { integer } from '@/lib/server/admin-query';
export const GET=(req:Request)=>handle(async()=>{await requireAdmin(req);const params=new URL(req.url).searchParams;return listQuestions(params,integer(params.get('page')||1,1,100000,'page'),integer(params.get('size')||25,1,50,'page size'));});
export const POST=(req:Request)=>handle(async()=>{await requireAdmin(req);const b=await body(req,30000);return saveQuestion(b.question,null,b.reviewed===true,typeof b.review_note==='string'?b.review_note:'',b.distinct_objectives_confirmed===true);});
