import 'server-only';
import { cookies } from 'next/headers';
import { createHash,randomBytes,scryptSync,timingSafeEqual } from 'node:crypto';
import { database } from './db';
import { ApiError,requireValue } from './errors';
export const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const cookieOptions={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict' as const,path:'/'};
export async function visitor(create=false) {
  const jar=await cookies();let token=jar.get('cbt_visitor')?.value;
  if(!token||!/^[a-f0-9]{64}$/.test(token)) {
    if(!create)throw new ApiError(401,'This attempt belongs to another browser or its session has expired.');
    token=randomBytes(32).toString('hex');jar.set('cbt_visitor',token,{...cookieOptions,maxAge:60*60*24*180});
  }
  return hash(token);
}
export function sameOrigin(req:Request) {
  const origin=process.env.APP_ORIGIN||new URL(req.url).origin;
  requireValue(req.headers.get('origin')===origin,403,'Reload this page before trying again.');
}
export async function rateLimit(req:Request,scope:string,limit:number,seconds:number) {
  // On Vercel this header is supplied by the platform; include a global bucket as a hard ceiling for login.
  const ip=req.headers.get('x-vercel-forwarded-for')?.split(',')[0]||req.headers.get('x-forwarded-for')?.split(',')[0]||'local';
  const start=Math.floor(Date.now()/1000/seconds)*seconds;
  const result=await database().query(`insert into private.rate_limits(scope,subject,window_start,count) values($1,$2,$3,1) on conflict(scope,subject,window_start) do update set count=private.rate_limits.count+1 returning count`,[scope,hash(ip),start]);
  if(result.rows[0].count>limit)throw new ApiError(429,'Too many requests. Please try again later.');
}
export function passwordMatches(password:string,encoded:string) {
  const [scheme,salt,digest]=encoded.split(encoded.includes('$')?'$':':');
  if(scheme!=='scrypt'||!salt||!digest||!/^[a-f0-9]{128}$/.test(digest))return false;
  const actual=scryptSync(password,salt,64);return timingSafeEqual(actual,Buffer.from(digest,'hex'));
}
export async function login(req:Request,password:string) {
  sameOrigin(req);await rateLimit(req,'admin-login',5,900);
  const window=Math.floor(Date.now()/900000);
  const global=await database().query(`insert into private.rate_limits values('admin-global','all',$1,1) on conflict(scope,subject,window_start) do update set count=private.rate_limits.count+1 returning count`,[window]);
  requireValue(global.rows[0].count<=30,429,'Login temporarily limited.');
  requireValue(password.length<=256&&passwordMatches(password,process.env.ADMIN_PASSWORD_HASH||''),401,'Incorrect password.');
  const token=randomBytes(32).toString('hex');
  await database().query(`insert into private.admin_sessions values($1,now()+interval '8 hours')`,[hash(token)]);
  (await cookies()).set('cbt_admin',token,{...cookieOptions,maxAge:8*3600});
}
export async function requireAdmin(req:Request) {
  if(req.method!=='GET')sameOrigin(req);
  const token=(await cookies()).get('cbt_admin')?.value;
  requireValue(token&&/^[a-f0-9]{64}$/.test(token),401,'Admin login required.');
  const result=await database().query('select token_hash from private.admin_sessions where token_hash=$1 and expires_at>now()',[hash(token)]);
  requireValue(result.rowCount,401,'Admin session expired.');
}
export async function logout(req:Request) {
  await requireAdmin(req);const jar=await cookies();const token=jar.get('cbt_admin')!.value;
  await database().query('delete from private.admin_sessions where token_hash=$1',[hash(token)]);jar.delete('cbt_admin');
}
