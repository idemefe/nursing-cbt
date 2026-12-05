import { handle } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/security';
import { dashboard } from '@/lib/server/admin-management';
export const GET=(req:Request)=>handle(async()=>{await requireAdmin(req);return dashboard();});
