import { handle } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/security';
import { importReviewQueue } from '@/lib/server/admin-management';
import { integer } from '@/lib/server/admin-query';
export const GET=(req:Request)=>handle(async()=>{await requireAdmin(req);return importReviewQueue(integer(new URL(req.url).searchParams.get('page')||1,1,100000,'page'));});
