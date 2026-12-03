/* Rifas — caché del shell público para recuperar la interfaz sin conexión. */
'use strict';
const CACHE_NAME='rifas-shell-v12';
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
 const shell=u.origin===self.location.origin&&['/','/index.html','/config.js','/brand-system.css','/brand-interactions.js','/theme-catalog.js','/x7k9m2p4q8w1n5v3.html'].includes(u.pathname);
 const sdk=u.hostname==='cdn.jsdelivr.net'&&u.pathname==='/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
 if(!shell&&!sdk)return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE_NAME);try{
  const res=await fetch(req);if(res&&(res.ok||res.type==='opaque'))cache.put(req,res.clone()).catch(()=>{});return res;
 }catch(_){const hit=await cache.match(req)||await cache.match(u.pathname);if(hit)return hit;throw _;}})());
});