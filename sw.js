// Centillion Play service worker — fully offline play.
// FUTURE UPDATES CHECKLIST: every new game world MUST be embedded in
// index.html (id="embedded-<id>") AND listed in PRECACHE below, so offline
// play never 404s. Bump CACHE version on every deploy.
const CACHE = 'centillion-play-v2026-12-27-2015-landing-home';
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest', './app.js',
  './favicon.svg',
  './assets/crossroads.cworld.json',
  './assets/chaos-canyon.cworld.json',
  './assets/sky-obby.cworld.json',
  './assets/centillion-town.cworld.json',
  './assets/pirate-cove.cworld.json',
  './assets/lava-leap.cworld.json',
  './assets/kings-castle.cworld.json',
  './assets/grand-prix.cworld.json',
  './assets/steal-an-egg.cworld.json',
  './assets/centillion-select.cworld.json'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.pathname.startsWith('/api/')) return; // live chat/accounts: network, app falls back offline
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok && url.origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
  );
});
