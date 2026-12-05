import { readFile,readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Pool } from 'pg';
const connectionString=process.env.MIGRATION_DATABASE_URL;
if(!connectionString)throw new Error('Set MIGRATION_DATABASE_URL.');
const ca=process.env.DATABASE_SSL_CA?.replace(/\\n/g,'\n');
const db=new Pool({connectionString,max:1,ssl:{rejectUnauthorized:true,...(ca?{ca}:{})}});
const client=await db.connect();
try{
  await client.query('BEGIN');await client.query('select pg_advisory_xact_lock(703251)');
  await client.query('create schema if not exists private');
  await client.query('create table if not exists private.schema_migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())');
  await client.query('alter table private.schema_migrations enable row level security');
  await client.query('revoke all on private.schema_migrations from public');
  for(const name of (await readdir('supabase/migrations')).filter(n=>n.endsWith('.sql')).sort()){
    const text=await readFile(`supabase/migrations/${name}`,'utf8');const digest=createHash('sha256').update(text).digest('hex');
    const existing=(await client.query('select sha256 from private.schema_migrations where name=$1',[name])).rows[0];
    if(existing){if(existing.sha256!==digest)throw new Error(`Previously applied migration changed: ${name}`);continue;}
    // Adopt the published Phase3schema when it was installed manually before migration tracking.
    const legacy=name==='001_app.sql'&&(await client.query("select to_regclass('private.import_reviews') is not null and to_regclass('private.attempt_items') is not null and to_regprocedure('private.protect_published_membership()') is not null as present")).rows[0].present;
    if(!legacy)await client.query(text);
    await client.query('insert into private.schema_migrations(name,sha256) values($1,$2)',[name,digest]);
    console.log(`${legacy?'Recorded existing':'Applied'} ${name}`);
  }
  await client.query('revoke all on private.schema_migrations from nursing_runtime');
  await client.query('COMMIT');
}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();await db.end();}
