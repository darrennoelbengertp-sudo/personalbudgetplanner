const CACHE_NAME = "wealth-journal-v7";

const APP_FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./ios.css",
  "./config.js",
  "./app.js",
  "./stage2.js",
  "./stage3.js",
  "./stage4.js",
  "./stage5.js",
  "./stage6.js",
  "./stage7.js",
  "./stage8.js",
  "./stage9.js",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js",
  "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
  "./manifest.json",
  "./dnb-icon.png",
  "./dnb-wealth-management.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // One missing file must never stop the app from installing.
      .then(cache => Promise.allSettled(APP_FILES.map(file => cache.add(file))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  // Never cache Supabase requests or external API data.
  /* Libraries are served from the phone so the app can start offline. */
  if (url.hostname === "cdn.jsdelivr.net") {
    event.respondWith(caches.match(request).then(hit => hit || fetch(request)));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.method !== "GET") return;

  event.respondWith(
    fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      return cached || caches.match("./index.html");
    })
  );
});

self.addEventListener("push", event => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(self.registration.showNotification(data.title || "Wealth Journal",
    { body: data.body || "", icon: "./dnb-icon.png" }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("./"));
});
