// Fursah House service worker. Deliberately small: it makes the site installable, keeps
// fingerprinted static files for speed, and shows a branded page when there's no connection.
//
// What it never stores: pages (HTML), data requests, Server Actions, auth, API responses or
// anything from another origin. Pages always come from the network, so a signed-in founder's
// dashboard is never kept on the device and every deploy is visible on the next navigation.

const VERSION = "v1";
const STATIC_CACHE = `fh-static-${VERSION}`;
const OFFLINE_CACHE = `fh-offline-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const MAX_STATIC_ENTRIES = 300;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("fh-") && k !== STATIC_CACHE && k !== OFFLINE_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** Build output whose file name changes with its content: safe to keep and reuse. */
function isFingerprintedStatic(url) {
  return url.pathname.startsWith("/_next/static/");
}

/** Public brand images that rarely change: reuse, but refresh in the background. */
function isPublicIcon(url) {
  return url.pathname.startsWith("/icons/") || url.pathname === "/icon.svg";
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return; // forms, uploads and Server Actions: untouched
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase, analytics, external sites

  if (request.mode === "navigate") {
    // Pages: network only. Offline, show the branded fallback instead of the browser's error.
    event.respondWith(
      fetch(request).catch(() =>
        caches.open(OFFLINE_CACHE).then((cache) => cache.match(OFFLINE_URL)),
      ),
    );
    return;
  }

  if (isFingerprintedStatic(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok && res.type === "basic") {
          await cache.put(request, res.clone());
          trim(cache);
        }
        return res;
      }),
    );
    return;
  }

  if (isPublicIcon(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        const fresh = fetch(request)
          .then((res) => {
            if (res.ok && res.type === "basic") cache.put(request, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || fresh;
      }),
    );
  }
  // Everything else (data, RSC payloads, images from storage, robots, etc.) goes straight to the
  // network as if there were no service worker.
});

/** Keeps the static cache bounded: old builds' files are dropped first (insertion order). */
async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_STATIC_ENTRIES; i++) await cache.delete(keys[i]);
}
