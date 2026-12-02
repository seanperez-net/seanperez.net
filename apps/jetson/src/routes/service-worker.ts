/*
 * Qwik Router bundles any file called "service-worker" and `<ServiceWorkerRegister />` (root.tsx)
 * registers it, as apps/web's.
 *
 * jetson's worker (2026-12-02) is deliberately smaller than apps/web's: every page and endpoint
 * here is `Cache-Control: private, no-store` (routes/layout.tsx) and shows LIVE state, so nothing
 * from the Worker is ever stored on the device. A stale map or a stale "Armed" is worse than an
 * honest "offline". It only:
 * - stores the static offline page and the icons at install (`SHELL`);
 * - shows `/offline.html` when a NAVIGATION fails (no network, tunnel down). Everything else (loaders,
 *   `/rover/*`, WHEP, Access's `/cdn-cgi/`, map tiles) is left to the browser, untouched.
 * The app itself already handles a dropped link while open (rover-context's `offline` feed, the
 * camera view's retry, the drive pad's dead-man). Having a worker plus the manifest is also what
 * makes the page installable (PWA).
 * Update: bump `VERSION` when SHELL changes; the old cache is deleted on activate.
 */
export declare const self: ServiceWorkerGlobalScope;

const VERSION = "1";
const CACHE = `jetson-shell-${VERSION}`;
const OFFLINE = "/offline.html";
const SHELL = [
  OFFLINE,
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/manifest.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // `reload`: past the HTTP cache, so a new version stores the new files.
      await cache.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("jetson-shell-") && key !== CACHE)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    // Network as usual (Access's redirect included); only a FAILED fetch gets the offline page.
    event.respondWith(
      fetch(req).catch(
        async () =>
          (await caches.match(OFFLINE)) ??
          new Response("Offline", { status: 503 }),
      ),
    );
    return;
  }
  // The shell files themselves, offline (the offline page's icon).
  if (SHELL.includes(url.pathname)) {
    event.respondWith(
      fetch(req).catch(
        async () =>
          (await caches.match(url.pathname)) ??
          new Response("", { status: 503 }),
      ),
    );
  }
});
