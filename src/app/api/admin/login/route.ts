import { body,handle } from '@/lib/server/http';
import { login } from '@/lib/server/security';
import { requireValue } from '@/lib/server/errors';
export const POST=(req:Request)=>handle(async()=>{const b=await body(req,2000);requireValue(typeof b.password==='string',400,'Password required.');await login(req,b.password);return {signed_in:true};});
