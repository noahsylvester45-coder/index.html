// Keeps a copy of the game on the device so it opens and plays with no internet.
const V='avalanche-ce90155446',FILES=['./','three.min.js','icon-180.png','icon-512.png','manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==V&&n!=='fonts').map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  if(u.host.startsWith('fonts.')){e.respondWith(caches.open('fonts').then(async c=>(await c.match(e.request))||fetch(e.request).then(r=>{c.put(e.request,r.clone());return r})));return}
  if(u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  if(e.request.mode==='navigate'){const net=fetch(e.request).then(r=>{if(r.ok){const k=r.clone();caches.open(V).then(c=>c.put('./',k))}return r});
    e.respondWith(Promise.race([net,new Promise((_,no)=>setTimeout(no,3000))]).catch(()=>caches.match('./').then(r=>r||net)));return}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});
