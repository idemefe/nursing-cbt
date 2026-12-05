import { body,handle } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/security';
import { allocateFutureCbts } from '@/lib/server/admin-bank';
import { requireValue } from '@/lib/server/errors';
export const POST=(req:Request)=>handle(async()=>{await requireAdmin(req);const b=await body(req,1000);requireValue(Number.isSafeInteger(b.maximum)&&b.maximum>=1&&b.maximum<=10,400,'Create between1and10tests per request.');return allocateFutureCbts(b.maximum);});
