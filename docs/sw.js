const cacheName = 'sky-v18';
const assets = ['./','index.html','sky.css','astronomy.js','sky.js','icons.js','red-moon.js','app.js','ical.js','calendar.js','satellite.js','passes.js','alerts.js','conditions.js','happenings.js','solar.js','collapse.js','details.js','today.js','markets.js','outlets.js','reading.js','navigation.js','manifest.webmanifest','icon.png','Moon.jpg','Venus.jpg','Mars.jpg','Saturn.jpg','Jupiter.jpg','Mercury.jpg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('sky-') && k!==cacheName).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{
  if(new URL(event.request.url).origin===location.origin)
    event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));
});
