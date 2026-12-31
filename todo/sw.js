// Keeps a copy of the app page so it opens without signal. The network is always tried first,
// so a new version shows up on the next open. It never touches GitHub API requests.
const CACHE = "todo-shell";
const FILES = ["./", "app.js", "style.css", "font.woff2", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const opts = { ignoreSearch: true };
    const net = fetch(e.request, { cache: "no-cache" }).then(async r => { if (r.ok) await cache.put(e.request, r.clone()); return r; });
    net.catch(() => {});
    const slow = new Promise(r => setTimeout(r, 3000));
    try {
      const first = await Promise.race([net, slow]);
      if (first) return first;
    } catch {}
    return (await cache.match(e.request, opts)) || net;
  })());
});
