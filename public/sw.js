const STATIC_CACHE = "khaofox-static-v5";
const PAGE_CACHE = "khaofox-pages-v5";
const ASSET_CACHE = "khaofox-assets-v5";
const ACTIVE_CACHES = [STATIC_CACHE, PAGE_CACHE, ASSET_CACHE];

const PRECACHE_ASSETS = [
  "/offline.html",
  "/favicon.ico",
  "/icons/chaskbox-favicon-32.png",
  "/icons/chaskbox-app-192.png",
  "/icons/chaskbox-app-512.png",
  "/icons/chaskbox-maskable-512.png",
  "/icons/chaskbox-apple-180.png",
  "/khaofox.png",
  "/chaskbox-logo.png",
  "/categories/all.jpg",
  "/categories/bbq.jpg",
  "/categories/biryani.jpg",
  "/categories/chai.jpg",
  "/categories/desserts.jpg",
  "/categories/karahi.jpg",
  "/categories/pizza.jpg",
  "/categories/zinger.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .open(STATIC_CACHE)
        .then((cache) => cache.addAll(PRECACHE_ASSETS))
        .catch(() => undefined),
      // Warm landing page cache immediately on install so offline home works after first load
      fetch("/", { cache: "no-store" })
        .then((res) => {
          if (res && res.ok) {
            return caches
              .open(PAGE_CACHE)
              .then((cache) => cache.put("/", res.clone()));
          }
        })
        .catch(() => undefined),
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Allow the client page to warm "/" into PAGE_CACHE right after SW controls the page
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "WARM_HOME") {
    event.waitUntil(
      fetch("/", { cache: "no-store" })
        .then((res) => {
          if (res && res.ok) {
            return caches
              .open(PAGE_CACHE)
              .then((cache) => cache.put("/", res.clone()));
          }
        })
        .catch(() => undefined)
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API routes or SSE real-time streams
  if (url.pathname.startsWith("/api/")) return;

  // Serve precached offline fallback page directly if requested explicitly
  if (url.pathname === "/offline.html") {
    event.respondWith(
      caches.match("/offline.html").then((cached) => cached || fetch(request))
    );
    return;
  }

  // 1. Page navigations (HTML documents)
  if (request.mode === "navigate") {
    // Landing page ("/"): network-first, falls back to cached landing page when offline!
    if (url.pathname === "/") {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              void caches
                .open(PAGE_CACHE)
                .then((cache) => cache.put("/", copy));
            }
            return response;
          })
          .catch(async () => {
            const cachedHome = await caches.match("/");
            if (cachedHome) return cachedHome;
            const offlinePage = await caches.match("/offline.html");
            return offlinePage || Response.error();
          })
      );
      return;
    }

    // Any OTHER page (/restaurants/*, /track, /about, /partner/*, etc.):
    // Always require live internet; when offline, show branded Chaskbox No Internet screen!
    event.respondWith(
      fetch(request).catch(async () => {
        const offlinePage = await caches.match("/offline.html");
        return offlinePage || Response.error();
      })
    );
    return;
  }

  // 2. Next.js RSC soft-navigation fetches: never serve stale cache when offline
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) {
    return;
  }

  // 3. Static JS/CSS/Font/Icon/Category assets (needed to render cached landing page offline)
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/categories/") ||
    url.pathname === "/favicon.ico" ||
    url.pathname === "/khaofox.png" ||
    url.pathname === "/chaskbox-logo.png";

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              void caches
                .open(ASSET_CACHE)
                .then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
    return;
  }

  // 4. Next.js Image Optimizer assets (restaurant covers/logos shown on landing page)
  if (url.pathname.startsWith("/_next/image")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            void caches
              .open(ASSET_CACHE)
              .then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || Response.error())
        )
    );
  }
});

// PWA Web Push Notification Handler (Live Order Status Updates)
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {
    title: "Chaskbox Order Update",
    body: "Your order status has been updated.",
    icon: "/icons/chaskbox-app-192.png",
    badge: "/icons/chaskbox-favicon-32.png",
    tag: "khaofox-order",
    url: "/track",
  };
  try {
    const parsed = event.data.json();
    data = { ...data, ...parsed };
  } catch {
    data.body = event.data.text() || data.body;
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon,
      badge: data.badge,
      tag: data.tag,
      vibrate: [150, 80, 150],
      data: { url: data.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/track";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientsList) => {
        for (const client of clientsList) {
          if (client.url.includes(targetUrl) && "focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
