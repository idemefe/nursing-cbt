import { handle } from '@/lib/server/http';
import { visitor } from '@/lib/server/security';
import { getResults } from '@/lib/server/results';
import { requireValue } from '@/lib/server/errors';
export const GET=(req:Request,ctx:{params:Promise<{id:string}>})=>handle(async()=>{
  const {id}=await ctx.params;requireValue(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id),404,'Attempt not found.');
  const sp=new URL(req.url).searchParams;
  const page=Number(sp.get('page')||1);requireValue(Number.isSafeInteger(page)&&page>=1&&page<=25,400,'Invalid review page.');
  const rawFilter=sp.get('filter')||'all';
  const kind=rawFilter==='incorrect'||rawFilter==='skipped'?rawFilter:'all';
  const course=sp.get('course')||'';
  return getResults(await visitor(),id,page,{kind,course});
});
