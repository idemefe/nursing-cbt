import { attemptOperation } from '@/lib/server/attempts';
import { body,handle } from '@/lib/server/http';
import { sameOrigin,visitor } from '@/lib/server/security';
import { requireValue } from '@/lib/server/errors';
export const POST=(req:Request,ctx:{params:Promise<{id:string}>})=>handle(async()=>{sameOrigin(req);const {id}=await ctx.params;requireValue(/^[a-f0-9-]{36}$/i.test(id),404,'Attempt not found.');return attemptOperation(await visitor(),id,'submit',await body(req,30000));});
