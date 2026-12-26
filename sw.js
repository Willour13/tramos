// tRamos: guarda la app para usarla sin conexión. La página nueva la pone la propia app al pulsar Actualizar
const C='tramos',B=self.registration.scope,F=['manifest.webmanifest','icono-192.png','icono-512.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(C);if(!await c.match(B)){const r=await fetch(B+'index.html',{cache:'reload'});if(!r.ok)throw 0;await c.put(B,new Response(await r.blob(),{headers:{'Content-Type':'text/html; charset=utf-8'}}))}await c.addAll(F.map(f=>B+f));self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(B))return;if(e.request.mode==='navigate')return e.respondWith(caches.match(B).then(r=>r||fetch(e.request)));if(F.some(f=>u.pathname.endsWith('/'+f)))e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
