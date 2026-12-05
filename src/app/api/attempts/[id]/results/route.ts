import { handle } from '@/lib/server/http';
import { visitor } from '@/lib/server/security';
import { getResults } from '@/lib/server/results';
import { requireValue } from '@/lib/server/errors';
export const GET=(req:Request,ctx:{params:Promise<{id:string}>})=>handle(async()=>{
  const {id}=await ctx.params;requireValue(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id),404,'Attempt not found.');
  const page=Number(new URL(req.url).searchParams.get('page')||1);requireValue(Number.isSafeInteger(page)&&page>=1&&page<=25,400,'Invalid review page.');
  return getResults(await visitor(),id,page);
});
