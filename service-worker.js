/* Rifas — shell rápido: HTML actualizado y recursos estáticos servidos desde caché. */
'use strict';
const CACHE_NAME='rifas-shell-v20';
const HTML_PATHS=new Set(['/','/index.html','/x7k9m2p4q8w1n5v3.html']);
const ASSET_PATHS=new Set(['/config.js','/brand-system.css','/brand-interactions.js','/theme-catalog.js']);
const SDK_HOST='cdn.jsdelivr.net';
const SDK_PATH='/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
const SHELL=['/','/index.html','/config.js','/brand-system.css','/brand-interactions.js','/theme-catalog.js','/x7k9m2p4q8w1n5v3.html','https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE_NAME);
 await Promise.all(SHELL.map(async url=>{try{
  const req=new Request(url,{mode:url.startsWith('http')?'no-cors':'same-origin',cache:'reload'});
  const res=await fetch(req);if(res&&(res.ok||res.type==='opaque'))await cache.put(url,res);
 }catch(_){}}));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('rifas-shell-')&&k!==CACHE_NAME).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET')return;
 const u=new URL(req.url);
 if(u.origin!==self.location.origin&&!(u.hostname===SDK_HOST&&u.pathname===SDK_PATH))return;
 const html=u.origin===self.location.origin&&HTML_PATHS.has(u.pathname);
 const asset=u.origin===self.location.origin&&ASSET_PATHS.has(u.pathname);
 const sdk=u.hostname===SDK_HOST&&u.pathname===SDK_PATH;
 if(!html&&!asset&&!sdk)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE_NAME);
  if(html){
   try{const fresh=await fetch(req);if(fresh&&fresh.ok)cache.put(req,fresh.clone()).catch(()=>{});return fresh;}
   catch(_){const hit=await cache.match(req)||await cache.match(u.pathname);if(hit)return hit;throw _;}
  }
  const hit=await cache.match(req)||await cache.match(u.href);
  const refresh=fetch(req).then(res=>{if(res&&(res.ok||res.type==='opaque'))cache.put(req,res.clone()).catch(()=>{});return res;}).catch(()=>null);
  if(hit){event.waitUntil(refresh.then(()=>{}));return hit;}
  const fresh=await refresh;if(fresh)return fresh;
  throw new Error('Recurso temporalmente no disponible');
 })());
});
