/// <reference lib="webworker" />
const worker=self as unknown as ServiceWorkerGlobalScope;
const CACHE='prehall-shell-v10';
const PRECACHE=['/icon-192.png','/icon-512.png','/apple-touch-icon.png','/manifest.webmanifest'];

worker.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(PRECACHE).catch(()=>{});
    await worker.skipWaiting();
  })());
});

worker.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if((key.startsWith('nursing-practice-shell-')||key.startsWith('prehall-shell-'))&&key!==CACHE){
        await caches.delete(key);
      }
    }
    await worker.clients.claim();
  })());
});

worker.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==worker.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/admin'))return;
  const staticAsset=url.pathname.startsWith('/_next/static/')||PRECACHE.includes(url.pathname);
  const isShell=req.mode==='navigate'&&(url.pathname==='/'||url.pathname==='/drill');
  const isAttempt=req.mode==='navigate'&&url.pathname.startsWith('/attempt/');
  if(!staticAsset&&!isShell&&!isAttempt)return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(staticAsset){
      const saved=await cache.match(req);
      if(saved)return saved;
      const response=await fetch(req);
      if(response.ok)await cache.put(req,response.clone());
      return response;
    }
    if(isShell){
      const saved=await cache.match(req);
      const network=fetch(req).then(response=>{if(response.ok)void cache.put(req,response.clone());return response;});
      if(saved){event.waitUntil(network.catch(()=>{}));return saved;}
      try{return await network;}
      catch{return new Response('Reconnect to open Prehall for the first time.',{status:503,headers:{'Content-Type':'text/plain'}});}
    }
    try{
      const response=await fetch(req);
      if(response.ok)await cache.put(req,response.clone());
      return response;
    }catch{
      const saved=await cache.match(req);
      if(saved)return saved;
      return new Response('Reconnect to open this page for the first time. Your saved attempt stays on this device.',{status:503,headers:{'Content-Type':'text/plain'}});
    }
  })());
});
