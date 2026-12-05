import { ApiError } from './errors';
export function json(data:unknown,status=200) {return Response.json(data,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Vary':'Cookie','X-Robots-Tag':'noindex'}});}
export async function body(req:Request,max=200000) {
  const reader=req.body?.getReader();if(!reader)throw new ApiError(400,'Request body required.');
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new ApiError(413,'File too large; import in smaller batches.');}chunks.push(value);}
  try{const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('Object required');return parsed;}catch{throw new ApiError(400,'Invalid JSON object.');}
}
export async function handle(work:()=>Promise<unknown>) {
  try{return json(await work());}catch(error) {
    if(error instanceof ApiError)return json({error:error.message},error.status);
    console.error('Request failed:',error instanceof Error?error.name:'unknown');
    return json({error:'The service is unavailable. Your saved answers remain on this device; please retry.'},503);
  }
}
