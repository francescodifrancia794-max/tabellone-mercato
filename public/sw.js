// Conserva solo l'interfaccia. Le notizie arrivano sempre dalla rete: mai una notizia vecchia spacciata per nuova.
const CACHE = 'tabellone-5';
const FILE = ['/', '/stile.css', '/app.js', '/base.js', '/viste.js', '/conto.js', '/fanta.js', '/admin.js', '/tendine.js', '/archivo.woff2', '/archivo-ext.woff2', '/icona.svg', '/icona-192.png', '/distintivo.png', '/app.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const chiave = e.request.mode === 'navigate' ? '/' : u.pathname; if (!FILE.includes(chiave)) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(chiave, c))); } return r; }).catch(() => caches.match(chiave)));
});
self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch { /* vuota */ } e.waitUntil(self.registration.showNotification(d.titolo ?? 'Tabellone Mercato', { body: d.testo ?? '', tag: d.tag, icon: '/icona-192.png', badge: '/distintivo.png', lang: 'it', data: { url: d.url ?? '/' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const url = new URL(e.notification.data?.url ?? '/', location.origin).href; if (new URL(url).origin !== location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (l) => { const f = l[0]; if (f) { await f.focus(); return f.navigate ? f.navigate(url).catch(() => self.clients.openWindow(url)) : undefined; } return self.clients.openWindow(url); })); });
