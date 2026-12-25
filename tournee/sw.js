// Réseau d'abord : une mise à jour arrive dès l'ouverture suivante. Copie gardée pour rouler sans réseau.
const C = 'drop-12', F = ['./', 'index.html', 'app.js', 'calc.js', 'nav.js', 'leaflet.js', 'leaflet.css', 'leaflet-maplibre.js', 'zxing.js', 'zxing_reader.wasm', 'maplibre-gl.js', 'maplibre-gl.css', 'barlow-500.woff2', 'barlow-700.woff2', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => Promise.allSettled(F.map(f => c.add(new Request(f, { cache: 'reload' })))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.php')) return;
  e.respondWith((async () => { const c = await caches.open(C); try { const k = new AbortController(), t = setTimeout(() => k.abort(), 4000), r = await fetch(e.request.url, { signal: k.signal, cache: 'no-cache' }); clearTimeout(t); if (r.ok) c.put(e.request.url, r.clone()); return r; } catch { return (await c.match(e.request.url)) || (e.request.mode === 'navigate' && await c.match('index.html')) || Response.error(); } })());
});
