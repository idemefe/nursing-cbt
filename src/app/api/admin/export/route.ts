import { handle } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/security';
import { exportQuestions } from '@/lib/server/admin-management';
import { integer } from '@/lib/server/admin-query';
export const GET=(req:Request)=>handle(async()=>{await requireAdmin(req);const params=new URL(req.url).searchParams;return exportQuestions(params,integer(params.get('page')||1,1,100000,'page'));});
