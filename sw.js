const CACHE_NAME = "nihongo-book-v2";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./styles/book.css",
  "./js/app.js",
  "./js/storage.js",
  "./js/schema.js",
  "./js/audio.js",
  "./js/srs.js",
  "./js/study.js",
  "./js/views.js",
  "./icons/icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const isData = url.pathname.endsWith("/data/vocab.json") || url.pathname.endsWith(".json");
  const isNavigate = event.request.mode === "navigate";

  if (isData || isNavigate) {
    // 数据和页面优先走网络，离线时回退缓存，避免词库更新后长期拿到旧数据
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request) || caches.match(new URL("./index.html", self.registration.scope).href))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request).then((res) => {
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
