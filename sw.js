// Keeps ZoomX working without internet: the app's own files are served from the cache, refreshed in the background.
// Change the version on every release.
// Only caches named zoomx-ipad-* belong to this app (ZoomX for iPhone may share the same web address).
const PREFIX = 'zoomx-ipad-', CACHE = PREFIX + 'v2';
const FILES = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'src/app.js', 'src/model.js', 'src/geometry.js',
  'src/tools.js', 'src/gestures.js', 'src/render.js', 'src/icons.js', 'src/i18n.js', 'src/edit.js', 'src/fonts.js',
  'src/signature.js', 'src/pdf.js', 'src/pdfmath.js', 'src/keys.js',
  'fonts/varela_round.ttf', 'fonts/secular_one.ttf', 'fonts/suez_one.ttf', 'fonts/amatic_sc.ttf', 'fonts/karantina.ttf',
  'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/pdf-lib.min.js',
  'icons/logo.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => cached);
    return cached || fresh;
  }));
});
