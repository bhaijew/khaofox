const CACHE_NAME = "khaofox-pwa-v3";
const STATIC_ASSETS = [
  "/favicon.ico",
  "/icons/khaofox-favicon-32.png",
  "/icons/khaofox-app-192.png",
  "/icons/khaofox-app-512.png",
  "/icons/khaofox-maskable-512.png",
  "/icons/khaofox-apple-180.png",
  "/khaofox.png",
  "/khaofox-logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API routes or SSE real-time streams
  if (url.pathname.startsWith("/api/")) return;

  // Cache-first only for static PWA icon assets
  if (url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              void caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
    return;
  }

  // Network-first for everything else so live store open/close & menus are always fresh
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});
