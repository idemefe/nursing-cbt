import { randomBytes,scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline';
// Hidden terminal input; never accept passwords as process arguments or save the plaintext.
if(!process.stdin.isTTY){throw new Error('Run this in an interactive terminal.');}
process.stdout.write('Choose an admin password (at least 12 characters): ');
const rl=createInterface({input:process.stdin,output:process.stdout,terminal:false});
process.stdin.setRawMode(true);let password='';
process.stdin.on('data',(chunk:Buffer)=>{
  for(const ch of chunk.toString()){
    if(ch==='\u0003'){process.stdin.setRawMode(false);rl.close();process.exit(1);}
    if(ch==='\r'||ch==='\n'){
      process.stdin.setRawMode(false);rl.close();process.stdout.write('\n');
      if(password.length<12){console.error('Use at least 12 characters.');process.exit(1);}
      const salt=randomBytes(16).toString('hex');console.log('ADMIN_PASSWORD_HASH=scrypt:'+salt+':'+scryptSync(password,salt,64).toString('hex'));process.exit(0);
    }else if(ch==='\u007f'){password=password.slice(0,-1);}else password+=ch;
  }
});
