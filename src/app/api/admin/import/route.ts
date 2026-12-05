import { body,handle } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/security';
import { parseImport } from '@/lib/server/import-format';
import { bulkImport } from '@/lib/server/admin-bank';
import { ApiError,requireValue } from '@/lib/server/errors';
export const POST=(req:Request)=>handle(async()=>{await requireAdmin(req);const b=await body(req,2000000);requireValue(['json','csv'].includes(b.format),400,'Use JSON or CSV.');let questions;try{questions=parseImport(b.data,b.format);}catch(error){throw new ApiError(400,(error as Error).message);}return bulkImport(questions);});
