import { startAttempt } from '@/lib/server/attempts';
import { body,handle } from '@/lib/server/http';
import { requireValue } from '@/lib/server/errors';
import { sameOrigin,visitor,rateLimit } from '@/lib/server/security';
export const POST=(req:Request)=>handle(async()=>{
  sameOrigin(req);await rateLimit(req,'start-attempt',20,3600);
  const data=await body(req,2000);
  requireValue(Number.isSafeInteger(data.cbt_id)&&data.cbt_id>0&&/^[a-f0-9-]{36}$/i.test(data.start_key),400,'Invalid test request.');
  requireValue(typeof data.name==='string'&&data.name.length<=80,400,'Name must be80characters or fewer.');
  return startAttempt(await visitor(true),data.cbt_id,data.start_key,data.name.trim());
});
