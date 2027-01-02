const cacheName = 'sky-v27';
const assets = ['./','index.html','sky.css','astronomy.js','sky.js','icons.js','red-moon.js','compass.js','app.js','update.js','ical.js','calendar.js','satellite.js','passes.js','alerts.js','conditions.js','happenings.js','solar.js','collapse.js','details.js','today.js','markets.js','outlets.js','reading.js','pull-refresh.js','navigation.js','manifest.webmanifest','icon.png','Moon.jpg','Venus.jpg','Mars.jpg','Saturn.jpg','Jupiter.jpg','Mercury.jpg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('sky-') && k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.url.includes('version.json'))return;
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;
  event.respondWith(caches.open(cacheName).then(async cache=>{
    const hit=await cache.match(event.request);
    const fresh=fetch(event.request).then(response=>{if(response.ok)cache.put(event.request,response.clone());return response;}).catch(()=>hit);
    return hit||fresh;
  }));
});
