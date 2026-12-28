const cacheName = 'sky-v2';
const assets = ['./','index.html','sky.css','astronomy.js','sky.js','app.js','manifest.webmanifest','icon.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('sky-') && k!==cacheName).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{
  if(new URL(event.request.url).origin===location.origin)
    event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));
});
