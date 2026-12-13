/*
 * SamIAm service worker (D-055). Deliberately minimal, for privacy:
 *  - It caches ONLY public, content-hashed build files (/_next/static/), the app icons, and the offline page.
 *  - It NEVER caches pages, API responses (/api/), sign-in routes (/auth/), Next.js data/RSC requests, media,
 *    or anything from another origin. Pages are always fetched from the network; when the network is down,
 *    a navigation shows the offline page instead.
 *  - Updates: the browser re-checks this file on each navigation (served with no-cache). A new version installs,
 *    takes over (skipWaiting + clients.claim) and deletes older SamIAm caches.
 */
"use strict";

const VERSION = "v1";
const CACHE = "samiam-static-" + VERSION;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"];

const STATIC_PREFIXES = ["/_next/static/", "/icons/"];
const STATIC_FILES = [OFFLINE_URL, "/favicon.ico"];

function isCacheableStatic(url) {
  if (STATIC_FILES.includes(url.pathname)) return true;
  return STATIC_PREFIXES.some((p) => url.pathname.startsWith(p));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("samiam-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Page loads: always go to the network, never store the response (pages can contain private chats or account data).
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL, { cacheName: CACHE }).then((cached) => cached || new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } })),
      ),
    );
    return;
  }

  // Everything that isn't a public static asset (APIs, RSC payloads, media, auth) is left to the browser.
  if (!isCacheableStatic(url)) return;
  if (request.headers.has("range")) return;

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          // Store only complete, same-origin, successful responses that aren't marked private.
          const cc = response.headers.get("Cache-Control") || "";
          if (response.ok && response.status === 200 && response.type === "basic" && !/no-store|private/i.test(cc) && !response.headers.has("Set-Cookie")) {
            cache.put(request, response.clone()).catch(() => undefined);
          }
          return response;
        });
      }),
    ),
  );
});
