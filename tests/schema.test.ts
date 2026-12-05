import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { seedBank } from '../tools/app/seed-bank';
import type { PoolClient } from 'pg';
test('real Postgres schema seeds exactly10 complete CBTs and excludes held content',async()=>{
  const db=new PGlite();
  try{
    await db.exec(await readFile('supabase/migrations/001_app.sql','utf8'));await db.exec(await readFile('supabase/migrations/002_admin.sql','utf8'));
    const adapter={query:async(text:string,values?:unknown[])=>{const r=await db.query(text,values);return {rows:r.rows,rowCount:r.rows.length||r.affectedRows};}} as unknown as PoolClient;
    await db.exec('BEGIN');const result=await seedBank(adapter);await db.exec('COMMIT');assert.equal(result.cbts,10);
    const count=await db.query<{n:number}>('select count(*)::int n from private.questions');assert.equal(count.rows[0].n,2666);
    const published=await db.query<{n:number}>('select count(*)::int n from private.cbts where published');assert.equal(published.rows[0].n,10);
    const held=await db.query<{n:number}>("select count(*)::int n from private.questions where review_status in ('uncertain','needs_review')");assert.equal(held.rows[0].n,0);
    await db.exec('BEGIN');assert.equal((await seedBank(adapter)).already_seeded,true);await db.exec('COMMIT');
    await db.exec("insert into private.cbts(title) values('Incomplete CBT')");
    await assert.rejects(db.exec("update private.cbts set published=true where title='Incomplete CBT'"));
    await db.exec('BEGIN');await db.exec("update private.questions set cbt_id=null where id=(select id from private.questions where cbt_id=1 limit 1)");
    const unpublish=await db.query<{published:boolean}>('select published from private.cbts where id=1');assert.equal(unpublish.rows[0].published,false);await db.exec('ROLLBACK');
    await db.exec('set role nursing_runtime');const backend=await db.query<{n:number}>('select count(*)::int n from private.questions');assert.equal(backend.rows[0].n,2666);await db.exec('reset role');
  }finally{await db.close();}
});
