import { handle } from '@/lib/server/http';
import { logout } from '@/lib/server/security';
export const POST=(req:Request)=>handle(async()=>{await logout(req);return {signed_out:true};});
