/** Run only against tests/start-preview.ts, never against a deployed project. */
import assert from 'node:assert/strict';
const origin='http://localhost:3002';let checks=0;
for(const path of ['session','dashboard','questions','cbts','export','audit','reviews']){
 const res=await fetch(`${origin}/api/admin/${path}`);assert.equal(res.status,401,path);assert(!JSON.stringify(await res.json()).includes('correct_answer'));checks++;
}
for(const path of ['import','verify','allocate']){
 const res=await fetch(`${origin}/api/admin/${path}`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});assert.equal(res.status,401,path);checks++;
}
let res=await fetch(`${origin}/api/admin/login`,{method:'POST',headers:{Origin:'https://untrusted.example','Content-Type':'application/json'},body:JSON.stringify({password:'wrong'})});assert.equal(res.status,403);checks++;
res=await fetch(`${origin}/api/admin/login`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','x-forwarded-for':'192.0.2.11'},body:JSON.stringify({password:'LocalPreview45!'})});assert.equal(res.status,200);const cookie=res.headers.get('set-cookie')||'';assert(/httponly/i.test(cookie)&&/samesite=strict/i.test(cookie));checks++;
for(let i=0;i<6;i++){
 res=await fetch(`${origin}/api/admin/login`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','x-forwarded-for':'192.0.2.12'},body:JSON.stringify({password:'wrong'})});assert.equal(res.status,i<5?401:429);checks++;
}
res=await fetch(`${origin}/data/private/app/flagged-drafts.json`);assert.equal(res.status,404);checks++;
console.log(JSON.stringify({http_security_checks_passed:checks,real_credentials_used:0}));
