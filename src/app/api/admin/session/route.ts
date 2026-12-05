import { handle } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/security';
export const GET=(req:Request)=>handle(async()=>{await requireAdmin(req);return {authenticated:true};});
