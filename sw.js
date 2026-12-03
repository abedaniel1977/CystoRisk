// CystoRisk – service worker: funciona offline depois da primeira visita.
const SCOPE = self.registration.scope;
const CACHE_PREFIX = `cystorisk:${encodeURIComponent(SCOPE)}:`;
const CACHE = CACHE_PREFIX + "v9";
const FILES = ["./", "index.html", "css/app.css", "js/app.js", "js/scores.js", "js/i18n.js", "js/fields.js", "manifest.webmanifest", "icons/icon.svg", "icons/favicon.svg", "icons/favicon-32.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png"];
const ASSETS = new Set(FILES.map((file) => new URL(file, SCOPE).href));
const PAGES = new Set([SCOPE, new URL("index.html", SCOPE).href]);

self.addEventListener("install", (event) => {
  // A instalação só termina quando a versão inteira estiver no cache.
  const requests = [...ASSETS].map((url) => new Request(url, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
async function fetchAsset(url) {
  // Abas controladas usam somente a versão ativa, inclusive online.
  const cache = await caches.open(CACHE);
  return (await cache.match(url)) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (ASSETS.has(request.url)) {
    event.respondWith(fetchAsset(request.url));
  } else if (request.mode === "navigate") {
    const url = new URL(request.url);
    url.search = "";
    if (PAGES.has(url.href)) event.respondWith(fetchAsset(url.href));
  }
});
