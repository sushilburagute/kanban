/* The registration URL carries the build identifier. Do not evict the
   active version until the next worker has installed successfully. */
const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE_NAME = "kanban-shell-" + VERSION;
const ARTWORK = [
  "/route.svg",
  "/pass.svg",
  "/camp.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];
const PAGES = ["/", "/boards", "/settings", "/stats", "/today", "/calendar", "/history"];

// Turbopack embeds lazy imports in the parent script, including nested imports
// such as the editor's Markdown renderer. Only follow local, hashed chunk paths.
async function cacheLazyChunks(cache, assets) {
  const seen = new Set([...assets].map((path) => path.split("?")[0]));
  let scripts = [...assets].filter((path) => /\.js(?:\?|$)/.test(path));
  while (scripts.length) {
    const next = new Set();
    await Promise.all(
      scripts.map(async (path) => {
        const response = await cache.match(path);
        if (!response) return;
        const source = await response.text();
        for (const match of source.matchAll(/["'](static\/chunks\/[\w.-]+\.(?:js|css))["']/g)) {
          const chunk = "/_next/" + match[1];
          if (seen.has(chunk)) continue;
          seen.add(chunk);
          next.add(chunk);
        }
      })
    );
    if (next.size) await cache.addAll([...next]);
    scripts = [...next].filter((path) => path.endsWith(".js"));
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const assets = new Set(ARTWORK);
      await Promise.all(
        PAGES.map(async (path) => {
          const response = await fetch(path, { cache: "reload" });
          if (!response.ok) throw Error("Unavailable offline page " + path);
          const html = await response.clone().text();
          for (const match of html.matchAll(
            /(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css|woff2)(?:\?[^"]*)?)"/g
          )) {
            assets.add(match[1]);
          }
          await cache.put(path, response);
        })
      );
      const manifest = await fetch("/offline-assets.json", { cache: "reload" });
      const chunks = manifest.ok ? await manifest.json() : [];
      for (const file of chunks) {
        if (file.startsWith("/_next/static/chunks/")) assets.add(file);
      }
      await cache.addAll([...assets]);
      if (!chunks.length) await cacheLazyChunks(cache, assets);
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "ACTIVATE") event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("kanban-shell-") && key !== CACHE_NAME) await caches.delete(key);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const asset = url.pathname.startsWith("/_next/static/") || ARTWORK.includes(url.pathname);
  const navigation =
    request.mode === "navigate" &&
    (PAGES.includes(url.pathname) || /^\/boards\/[\w-]+$/.test(url.pathname));
  if (!asset && !navigation) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = asset ? request : url.pathname;
      if (asset) {
        const hit = await cache.match(key, {
          ignoreSearch: url.pathname.startsWith("/_next/static/chunks/"),
        });
        if (hit) return hit;
      }
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(key, response.clone()).catch(() => {});
        return response;
      } catch {
        return (
          (await cache.match(key)) ||
          (navigation && (await cache.match("/boards"))) ||
          Response.error()
        );
      }
    })()
  );
});
