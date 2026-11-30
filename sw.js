// CystoRisk – service worker: funciona offline depois da primeira visita.
const CACHE = "cystorisk-v7";
const FILES = ["./", "index.html", "css/app.css", "js/app.js", "js/scores.js", "js/i18n.js", "manifest.webmanifest", "icons/icon.svg", "icons/favicon.svg", "icons/favicon-32.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Rede primeiro (para receber atualizações); cache se estiver offline.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request)));
});
