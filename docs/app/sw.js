/* LabPulse service worker: keeps the app available offline. */
const CACHE = 'labpulse-0.4.0';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const CDN = /^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/;

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting() });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())) });

function refresh(req, key){
  return fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key || req, copy)) } return r });
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/v1/')) return;                       // sync API: always live
  if (url.origin !== location.origin && !CDN.test(url.hostname)) return;
  if (req.mode === 'navigate') {                                       // app page: cached first, updated in the background
    e.respondWith(caches.match('./index.html').then(hit => { const net = refresh(req, './index.html').catch(() => hit); return hit || net }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => { const net = refresh(req).catch(() => hit); return hit || net }));
});
