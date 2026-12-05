/** Test-only, ephemeral Postgres wire bridge. Never deployed or imported by the app. */
import net from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import type { PoolClient } from 'pg';
import { seedBank } from '../tools/app/seed-bank';
const db=new PGlite();await db.exec(await readFile('supabase/migrations/001_app.sql','utf8'));await db.exec(await readFile('supabase/migrations/002_admin.sql','utf8'));
await db.exec('BEGIN');await seedBank({query:async(text:string,values?:unknown[])=>{const r=await db.query(text,values);return {rows:r.rows,rowCount:r.rows.length||r.affectedRows};}} as unknown as PoolClient);await db.exec('COMMIT');
const packet=(type:string,payload:Buffer)=>{const size=Buffer.alloc(4);size.writeInt32BE(payload.length+4);return Buffer.concat([Buffer.from(type),size,payload]);};
let queue=Promise.resolve();
const server=net.createServer(socket=>{
 let buffer=Buffer.alloc(0),started=false;
 socket.on('error',()=>{});
 socket.on('data',chunk=>{
  buffer=Buffer.concat([buffer,typeof chunk==='string'?Buffer.from(chunk):chunk]);
  if(!started){
   if(buffer.length<8)return;const size=buffer.readInt32BE(0);if(buffer.length<size)return;
   if(buffer.readInt32BE(4)===80877103){socket.write('N');buffer=buffer.subarray(size);return;}
   buffer=buffer.subarray(size);started=true;
   socket.write(Buffer.concat([packet('R',Buffer.from([0,0,0,0])),packet('S',Buffer.from('server_version\0'+'17.0\0')),packet('S',Buffer.from('client_encoding\0UTF8\0')),packet('S',Buffer.from('DateStyle\0ISO, MDY\0')),packet('S',Buffer.from('integer_datetimes\0on\0')),packet('Z',Buffer.from('I'))]));
  }
  while(buffer.length>=5){
   const length=buffer.readInt32BE(1)+1;if(buffer.length<length)break;
   const message=new Uint8Array(buffer.subarray(0,length));buffer=buffer.subarray(length);
   if(message[0]===88){socket.end();break;}
   queue=queue.then(async()=>{const reply=await db.execProtocolRaw(message);if(!socket.destroyed)socket.write(reply);}).catch(e=>{console.error(e instanceof Error?e.message:e);socket.destroy();});
  }
 });
});
const port=Number(process.env.NURSING_TEST_DB_PORT||55432);
server.listen(port,'127.0.0.1',()=>console.log(`Ephemeral test database ready at127.0.0.1:${port}`));
