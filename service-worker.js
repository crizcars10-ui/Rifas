/* Rifas — shell rápido: HTML actualizado y recursos estáticos servidos desde caché. */
'use strict';
const CACHE_NAME='rifas-shell-v27';
const HTML_PATHS=new Set(['/','/index.html']);
const ASSET_PATHS=new Set(['/app.js','/index-init.js','/config.js','/brand-system.css','/brand-interactions.js','/theme-catalog.js','/manifest.webmanifest','/app-icon.svg']);
const SDK_HOST='cdn.jsdelivr.net';
const SDK_PATH='/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
const SHELL=['/','/index.html','/app.js','/index-init.js','/config.js','/brand-system.css','/brand-interactions.js','/theme-catalog.js','/manifest.webmanifest','/app-icon.svg','https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'];

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {}
  const title = String(data.title || 'Novedades de la rifa').slice(0, 80);
  const options = {
    body: String(data.body || 'Hay novedades en nuestra plataforma.').slice(0, 240),
    icon: '/app-icon.svg',
    badge: '/app-icon.svg',
    data: { url: data.url || '/' },
    tag: data.campaignId ? 'rifas-' + data.campaignId : 'rifas-update',
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) { await client.navigate(target.href); return client.focus(); }
    }
    return self.clients.openWindow(target.href);
  })());
});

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
  if(hit)return hit;
  const fresh=await fetch(req);
  if(fresh&&(fresh.ok||fresh.type==='opaque'))cache.put(req,fresh.clone()).catch(()=>{});
  return fresh;
 })());
});
