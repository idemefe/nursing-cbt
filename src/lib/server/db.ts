import 'server-only';
import { Pool, type PoolClient } from 'pg';
let pool: Pool|undefined;
export function databaseConfigured() { return Boolean(process.env.DATABASE_URL); }
export function database() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_NOT_CONFIGURED');
  const ca=process.env.DATABASE_SSL_CA?.replace(/\\n/g,'\n');
  pool ??= new Pool({ connectionString:process.env.DATABASE_URL, max:1,
    ssl: ca?{rejectUnauthorized:true,ca}:process.env.NODE_ENV==='production'?{rejectUnauthorized:true}:undefined,
    idleTimeoutMillis:20000, connectionTimeoutMillis:10000 });
  return pool;
}
export async function transaction<T>(work:(db:PoolClient)=>Promise<T>):Promise<T> {
  const db=await database().connect();
  try { await db.query('BEGIN'); const result=await work(db); await db.query('COMMIT'); return result; }
  catch(error){ await db.query('ROLLBACK'); throw error; } finally {db.release();}
}
