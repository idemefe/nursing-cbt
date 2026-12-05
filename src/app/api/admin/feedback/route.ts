import {body,handle} from '@/lib/server/http';
import {requireAdmin} from '@/lib/server/security';
import {listFeedback,updateFeedback} from '@/lib/server/feedback';
export const GET=(req:Request)=>handle(async()=>{await requireAdmin(req);return listFeedback(new URL(req.url).searchParams);});
export const PATCH=(req:Request)=>handle(async()=>{await requireAdmin(req);return updateFeedback(await body(req,6000));});
