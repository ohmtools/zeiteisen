// Imported into the generated service worker (vite.config.ts), which fills its
// cache on install only; `src/lib/reset.ts` sends what "Delete data…" emptied.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "zeiteisen:refill") return;
  event.waitUntil(refill(event.data.cache, event.data.urls));
});

async function refill(name, urls) {
  const cache = await caches.open(name);
  await Promise.allSettled(
    urls.map(async (url) => {
      const response = await fetch(url, { cache: "reload" });
      // A copy: a redirected answer may not serve a page.
      if (response.ok) await cache.put(url, new Response(response.body, response));
    }),
  );
}
