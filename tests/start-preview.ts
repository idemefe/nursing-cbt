/** Isolated UI-test harness, excluded from deployment. No real admin credential is used. */
import { spawn,type ChildProcess } from 'node:child_process';
import { randomBytes,scryptSync } from 'node:crypto';
const dbPort=55435,port=3002;
const salt=randomBytes(16).toString('hex');
const password='LocalPreview45!';
const env={...process.env,NURSING_TEST_DB_PORT:String(dbPort),DATABASE_URL:`postgres://test@127.0.0.1:${dbPort}/test`,APP_ORIGIN:`http://localhost:${port}`,ADMIN_PASSWORD_HASH:`scrypt$${salt}$${scryptSync(password,salt,64).toString('hex')}`,NEXT_TELEMETRY_DISABLED:'1'};
let web:ChildProcess|undefined;
const db=spawn(process.execPath,['--import','tsx','tests/preview-db.ts'],{env,stdio:['ignore','pipe','inherit']});
db.stdout!.on('data',(chunk:Buffer)=>{process.stdout.write(chunk);if(!web&&chunk.toString().includes('Ephemeral test database ready')){web=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{env,stdio:'inherit'});web.on('exit',code=>{db.kill();process.exit(code||0);});}});
function stop(){web?.kill();db.kill();process.exit(0);}process.on('SIGINT',stop);process.on('SIGTERM',stop);
db.on('exit',code=>{web?.kill();process.exit(code||0);});
