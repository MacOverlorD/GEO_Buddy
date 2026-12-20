// App shell cache so the site opens with no signal. Firestore data has its own offline cache (see app.js).
const CACHE = 'geo-bingo-v3';
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
const FILES = ['/', '/index.html', '/bingo.html', '/admin.html', '/app.js', '/game.js', '/style.css', '/manifest.json', '/icon.svg',
  '/__/firebase/init.json', SDK + 'firebase-app.js', SDK + 'firebase-auth.js', SDK + 'firebase-firestore.js'];

// cache: 'reload' skips the browser HTTP cache, otherwise a new deploy can be cached as the old files
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// Network-first so a deploy shows up on the next load; cache when offline or after 3s on weak camp wifi.
self.addEventListener('fetch', e => {
  const url = e.request.url;
  if (e.request.method !== 'GET' || !(url.startsWith(self.location.origin) || url.startsWith(SDK))) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit && url.startsWith(SDK)) return hit; // versioned SDK URL never changes
    // fetch by URL: a navigate-mode Request can't be re-made with options
    const net = fetch(url, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    e.waitUntil(net.catch(() => {}));
    return Promise.race([net, new Promise(r => setTimeout(r, 3000, hit))]).catch(() => hit);
  }));
});
