import { Pool } from 'pg';
import { seedBank } from './seed-bank';
if(!process.env.MIGRATION_DATABASE_URL)throw new Error('Set MIGRATION_DATABASE_URL.');
const pool=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL,max:1,ssl:{rejectUnauthorized:true}});const client=await pool.connect();
try{await client.query('BEGIN');console.log(await seedBank(client));await client.query('COMMIT');}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();await pool.end();}
