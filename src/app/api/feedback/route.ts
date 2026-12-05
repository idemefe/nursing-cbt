import {body,handle} from '@/lib/server/http';
import {sameOrigin,visitor,hash} from '@/lib/server/security';
import {feedbackInput,submitFeedback} from '@/lib/server/feedback';
export const POST=(req:Request)=>handle(async()=>{
 sameOrigin(req);const input=feedbackInput(await body(req,6000));if(!input)return {ok:true};
 const ip=req.headers.get('x-vercel-forwarded-for')?.split(',')[0]||req.headers.get('x-forwarded-for')?.split(',')[0]||'local';
 return submitFeedback(await visitor(true),input,hash(ip));
});
