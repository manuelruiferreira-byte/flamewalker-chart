// Offline shell for Flamewalker Chart Community Edition. App files only: market data is never cached here.
const CACHE = 'fwce-0.1.0';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/chart.js', 'js/data.js', 'js/elliott.js', 'js/favorites.js',
  'js/format.js', 'js/indicators.js', 'js/patterns.js', 'js/sample.js', 'js/signals.js', 'data/calendar.json',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
// Cache storage is shared by every app on this origin: only this app's own older caches are removed.
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('fwce-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // exchange data goes straight to the network
  if (/signals(\.config)?\.json$|\.json$/.test(url.pathname) && !url.pathname.endsWith('calendar.json')) return; // feeds stay live
  // network first and revalidated, so a new release shows at once; the cache keeps the app usable offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request)));
});
