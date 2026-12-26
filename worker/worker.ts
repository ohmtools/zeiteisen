import type { AppFiles, WorkerTimes } from "./files";

declare const self: ServiceWorkerGlobalScope;
declare const APP_FILES: AppFiles;

/** Not in TypeScript's library yet */
type InstallEvent = ExtendableEvent & {
  addRoutes?: (routes: object[]) => Promise<void>;
};

const ran = Date.now();
const { version, pages, script, first, rest } = APP_FILES;
const { scope } = self.registration;
const [home, shared] = pages;
const files = new Set(
  [...first, ...rest].filter((path) => !pages.includes(path)),
);

/** "-precache-" and the scope: Workbox, should an older version of the app come back, clears such names away. */
const cacheOf = (part: string) =>
  `zeiteisen-precache-${part}-${version}-${scope}`;
/** Of their own, so that a start opens one small cache */
const FIRST = cacheOf("first");
const REST = cacheOf("rest");
const CATALOG = "catalog";
const CATALOG_ANSWERS = 200;
const PATIENCE = 5000;

const pathOf = ({ url }: Request) => new URL(url).pathname;

/** Without what the server says of the way to the browser */
function anew(body: BodyInit | null, answer: Response) {
  const headers = new Headers(answer.headers);
  for (const name of ["vary", "content-encoding", "content-length"])
    headers.delete(name);
  return new Response(body, { headers });
}

/** One file as it belongs to this version. Whatever is wrong with it: better none at all. */
async function load(path: string): Promise<Response> {
  // Files with their content in the name are the ones that the page has just fetched.
  const isNamed = path.includes("/assets/");
  const answer = await fetch(path, { cache: isNamed ? "default" : "no-cache" });
  if (!answer.ok) throw new Error(`${answer.status} for ${path}`);
  const isPage = answer.headers.get("content-type")?.startsWith("text/html");
  if (isPage !== pages.includes(path)) throw new Error(`No page: ${path}`);
  if (isPage) {
    const html = await answer.text();
    if (!html.includes(script)) throw new Error(`Another version: ${path}`);
    // Or it might be the answer of a redirect, which no page can be
    return anew(html, answer);
  }
  // The page asks for its script and fonts with an `Origin` and would not find them. Only then anew: Chromium
  // keeps a script compiled only in the server's own answer, 130 ms at each start of a slow phone.
  const vary = answer.headers.get("vary") ?? "";
  return /origin|\*/i.test(vary) ? anew(answer.body, answer) : answer;
}

async function fill(name: string, paths: string[]) {
  const cache = await caches.open(name);
  const there = (await cache.keys()).map(pathOf);
  await Promise.all(
    paths
      .filter((path) => !there.includes(path))
      .map(async (path) => cache.put(path, await load(path))),
  );
}
const fillAll = () => Promise.all([fill(FIRST, first), fill(REST, rest)]);

/**
 * The files of versions before stay for the tabs that still run them. They go as soon as the only window is
 * one of this version, and no other version is on its way.
 */
async function clearOld() {
  const names = await caches.keys();
  const windows = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const { installing, waiting } = self.registration;
  if (windows.length > 1 || installing || waiting) return;
  await Promise.all(
    names
      .filter((name) => name.startsWith("zeiteisen-precache-"))
      .filter((name) => name !== FIRST && name !== REST)
      .map((name) => caches.delete(name)),
  );
}

/** Of the versions up to 2.3, which had Workbox. The catalog's files are used on. */
async function clearWorkbox() {
  indexedDB.deleteDatabase("workbox-expiration");
  await caches.delete(`workbox-precache-v2-${scope}`);
}

/** The times of the last start, by the page that it became */
let start: { page: string; times: WorkerTimes } | undefined;

/** Where the answer to a page comes from is decided here and nowhere else. */
async function page(event: FetchEvent): Promise<Response> {
  const times: WorkerTimes = {
    ran,
    asked: Date.now(),
    opened: 0,
    found: 0,
    answered: 0,
  };
  start = { page: event.resultingClientId, times };
  const cache = await caches.open(FIRST);
  times.opened = Date.now();
  const path = pathOf(event.request).endsWith("/s/") ? shared : home;
  const found = await cache.match(path);
  times.found = Date.now();
  // Deleted by the person or the browser: the network is what is left.
  const answer = found ?? (await fetch(event.request));
  times.answered = Date.now();
  return answer;
}

async function file(request: Request): Promise<Response> {
  const path = pathOf(request);
  const cache = await caches.open(first.includes(path) ? FIRST : REST);
  return (
    (await cache.match(path)) ??
    // A tab of the version before
    (await caches.match(path, { ignoreVary: true })) ??
    fetch(request)
  );
}

/** The network first; what it once said stands in when it says nothing in time. */
async function catalog(event: FetchEvent): Promise<Response> {
  const { request } = event;
  const kept = () => caches.match(request, { cacheName: CATALOG });
  const fresh = fetch(request);
  event.waitUntil(
    fresh.then(
      async (answer) => {
        if (!answer.ok) return;
        const copy = answer.clone();
        const cache = await caches.open(CATALOG);
        await cache.put(request, copy);
        const old = (await cache.keys()).slice(0, -CATALOG_ANSWERS);
        await Promise.all(old.map((one) => cache.delete(one)));
      },
      () => {},
    ),
  );
  const late = new Promise<undefined>((resolve) =>
    setTimeout(resolve, PATIENCE),
  );
  try {
    return (
      (await Promise.race([fresh, late])) ?? (await kept()) ?? (await fresh)
    );
  } catch (error) {
    const answer = await kept();
    if (answer) return answer;
    throw error;
  }
}

self.addEventListener("install", (event: InstallEvent) => {
  event.waitUntil(fillAll());
  // Where the browser knows it, a start does not even wait for the worker.
  const routes = first.map((path) => ({
    condition: {
      urlPattern: { pathname: path, search: "" },
      ...(pages.includes(path) && { requestMode: "navigate" }),
    },
    source: { cacheName: FIRST },
  }));
  event.addRoutes?.(routes).catch(() => {});
});

self.addEventListener("activate", (event) => event.waitUntil(clearWorkbox()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET") return;
  if (pathname.includes("/catalog/")) return event.respondWith(catalog(event));
  if (origin !== self.location.origin) return;
  if (files.has(pathname) || pathname.includes("/assets/"))
    return event.respondWith(file(request));
  if (request.mode === "navigate") event.respondWith(page(event));
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
  // The page has its first picture: time to look after what is missing or over.
  if (event.data?.type === "STARTED") {
    const isOf = start?.page === (event.source as Client | null)?.id;
    event.ports[0]?.postMessage(isOf ? start!.times : null);
    event.waitUntil(Promise.allSettled([fillAll(), clearOld()]));
  }
});
