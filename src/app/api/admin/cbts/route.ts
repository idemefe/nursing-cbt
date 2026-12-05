import { body,handle } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/security';
import { listAdminCbts,saveCbt } from '@/lib/server/admin-management';
import { cbtInput } from '@/lib/server/cbt-input';
import { requireValue } from '@/lib/server/errors';
export const GET=(req:Request)=>handle(async()=>{await requireAdmin(req);return {cbts:await listAdminCbts()};});
export const POST=(req:Request)=>handle(async()=>{await requireAdmin(req);const input=cbtInput(await body(req,2000));requireValue(!input.published,400,'Create a draft CBT first.');return saveCbt(null,null,input);});
