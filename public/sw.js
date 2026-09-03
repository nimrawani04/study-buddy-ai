// StudyOS service worker — makes the installed app launch offline-tolerant.
const CACHE = "studyos-shell-v1";
const SHELL = ["/manifest.webmanifest", "/app-icon.png", "/favicon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache API/auth traffic or server functions.
  if (url.pathname.startsWith("/api") || url.pathname.startsWith("/_serverFn")) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && (request.destination === "image" || SHELL.includes(url.pathname))) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response(
          "<!doctype html><meta name='viewport' content='width=device-width,initial-scale=1'><body style=\"background:#12100e;color:#f5efe6;font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;text-align:center\"><div><h1 style=\"font-weight:500\">You're offline</h1><p style=\"opacity:.7\">Reconnect to load StudyOS.</p></div></body>",
          { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
        );
      }),
  );
});
