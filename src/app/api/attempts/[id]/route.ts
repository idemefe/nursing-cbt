import { attemptOperation } from '@/lib/server/attempts';
import { body,handle } from '@/lib/server/http';
import { sameOrigin,visitor } from '@/lib/server/security';
import { requireValue } from '@/lib/server/errors';
type Context={params:Promise<{id:string}>};
function valid(id:string){requireValue(/^[a-f0-9-]{36}$/i.test(id),404,'Attempt not found.');}
export const GET=(req:Request,ctx:Context)=>handle(async()=>{const {id}=await ctx.params;valid(id);const params=new URL(req.url).searchParams,revision=params.get('revision');const known=revision!==null&&/^\d+$/.test(revision)&&Number.isSafeInteger(Number(revision))?Number(revision):undefined;return attemptOperation(await visitor(),id,'read',undefined,params.get('state')==='1',known);});
export const PATCH=(req:Request,ctx:Context)=>handle(async()=>{sameOrigin(req);const {id}=await ctx.params;valid(id);return attemptOperation(await visitor(),id,'save',await body(req,30000),new URL(req.url).searchParams.get('state')==='1');});
