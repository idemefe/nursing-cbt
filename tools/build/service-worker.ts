/// <reference lib="webworker" />
const worker=self as unknown as ServiceWorkerGlobalScope;
const CACHE='nursing-practice-shell-v1';
worker.addEventListener('install',event=>{event.waitUntil(worker.skipWaiting());});
worker.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('nursing-practice-shell-')&&key!==CACHE)await caches.delete(key);await worker.clients.claim();})());});
worker.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==worker.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/admin'))return;
  const staticAsset=url.pathname.startsWith('/_next/static/');
  const navigation=req.mode==='navigate'&&(url.pathname==='/'||url.pathname.startsWith('/attempt/'));
  if(!staticAsset&&!navigation)return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(staticAsset){const saved=await cache.match(req);if(saved)return saved;const response=await fetch(req);if(response.ok)await cache.put(req,response.clone());return response;}
    try{const response=await fetch(req);if(response.ok)await cache.put(req,response.clone());return response;}
    catch{const saved=await cache.match(req);if(saved)return saved;return new Response('Reconnect to open this page for the first time. Your saved attempt stays on this device.',{status:503,headers:{'Content-Type':'text/plain'}});}
  })());
});
