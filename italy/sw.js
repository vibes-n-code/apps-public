// Keeps a copy of the app page so it opens without signal. The network is tried first, so a new
// version shows up on the next open. It never touches requests to other sites, such as GitHub.
const CACHE = "italy-shell";
const FILES = ["./", "app.js", "leaflet/leaflet.js", "leaflet/leaflet.css", "../common/store.js", "../common/lock.css", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(e.request, { cache: "no-cache" }).then(async r => { if (r.ok) await cache.put(e.request, r.clone()); return r; });
    net.catch(() => {});
    try {
      const first = await Promise.race([net, new Promise(r => setTimeout(r, 3000))]);
      if (first) return first;
    } catch {}
    return (await cache.match(e.request, { ignoreSearch: true })) || net;
  })());
});
