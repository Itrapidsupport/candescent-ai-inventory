/* App shell cache. Shared github.io origin: only ever touch caches with our own prefix. */
const PREFIX = "cai-inv-";
const CACHE = PREFIX + "v3";
const SHELL = ["./", "index.html", "styles.css?v=3", "app.js?v=3", "pdf.js?v=3", "compress-worker.js", "manifest.webmanifest",
  "vendor/jspdf.umd.min.js", "vendor/jspdf.plugin.autotable.min.js", "assets/logo.png", "assets/itrs.png", "assets/icon.svg", "assets/icon-180.png", "assets/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).catch(() => caches.match("index.html"))));
});
