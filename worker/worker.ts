import type { AppFiles, WorkerTimes } from "./files";

declare const self: ServiceWorkerGlobalScope;
declare const APP_FILES: AppFiles;

const ran = Date.now();
const { version, pages, script, first, rest } = APP_FILES;
const { scope } = self.registration;
const [home] = pages;
/** All addresses of the app's two pages, by each of which a server may know them */
const addresses = new Map(
  pages.flatMap((page) =>
    [page, `${page}index.html`, page.replace(/(.)\/$/, "$1")].map(
      (address) => [address, page] as const,
    ),
  ),
);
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

/** For answers that are on their way as a new version is let in */
const LAST_PATIENCE = 1000;

/** What takes longer counts as no answer. */
const late = () =>
  new Promise<undefined>((resolve) => setTimeout(resolve, PATIENCE));

const isThisComputer = (hostname: string) =>
  ["localhost", "127.0.0.1"].includes(hostname);

const pathOf = ({ url }: Request) => new URL(url).pathname;

/** Without what the server says of the way to the browser */
function anew(body: BodyInit | null, answer: Response) {
  const headers = new Headers(answer.headers);
  for (const name of ["vary", "content-encoding", "content-length"])
    headers.delete(name);
  return new Response(body, { headers });
}

/** Not every server says what each file is. */
const isPage = (answer: Response) =>
  answer.headers.get("content-type")?.startsWith("text/html") ?? false;

/** One file as it belongs to this version. Whatever is wrong with it: better none at all. */
async function load(path: string): Promise<Response> {
  // Files with their content in the name are the ones that the page has just fetched.
  const isNamed = path.includes("/assets/");
  const answer = await fetch(path, { cache: isNamed ? "default" : "no-cache" });
  if (!answer.ok) throw new Error(`${answer.status} for ${path}`);
  if (isPage(answer) !== pages.includes(path))
    throw new Error(`No page: ${path}`);
  if (isPage(answer)) {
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
      // Not those of another copy of the app below this address
      .filter((name) => name.endsWith(`-${scope}`))
      .filter((name) => name !== FIRST && name !== REST)
      .map((name) => caches.delete(name)),
  );
}

/** Of the versions up to 2.3, which had Workbox. The catalog's files are used on. */
async function clearWorkbox() {
  indexedDB.deleteDatabase("workbox-expiration");
  await caches.delete(`workbox-precache-v2-${scope}`);
}

/** What a store holds. A damaged disk refuses to open it: then it holds nothing. */
const found = (looked: Promise<Response | undefined>) =>
  looked.catch(() => undefined);
const inCache = async (name: string, path: string) =>
  (await caches.open(name)).match(path);

/** The times of the last start, by the page that it became */
let start: { page: string; times: WorkerTimes } | undefined;

/** Where the answer to a page of the app comes from is decided here and nowhere else. */
async function page(event: FetchEvent): Promise<Response> {
  const times: WorkerTimes = {
    ran,
    asked: Date.now(),
    opened: 0,
    found: 0,
    answered: 0,
  };
  start = { page: event.resultingClientId, times };
  const path = addresses.get(pathOf(event.request)) ?? home;
  const kept = await found(
    caches.open(FIRST).then((cache) => {
      times.opened = Date.now();
      return cache.match(path);
    }),
  );
  times.found = Date.now();
  // Deleted by the person or the browser: the network is what is left.
  const answer = kept ?? (await fetch(event.request));
  times.answered = Date.now();
  return answer;
}

/** Something else on the app's server, such as another copy below it. Without an answer the app opens. */
async function elsewhere(event: FetchEvent): Promise<Response> {
  const fresh = fetch(event.request).catch(() => undefined);
  return (await Promise.race([fresh, late()])) ?? page(event);
}

async function file(request: Request): Promise<Response> {
  const path = pathOf(request);
  return (
    (await found(inCache(first.includes(path) ? FIRST : REST, path))) ??
    // A tab of the version before
    (await found(caches.match(path, { ignoreVary: true }))) ??
    fetch(request)
  );
}

/** Not a login page before the server, nor its error */
const isOfCatalog = (answer: Response) => answer.ok && !isPage(answer);

const waiting = new Set<(why: Error) => void>();
/**
 * The answer, or none if a new version is let in before it begins: the browser lets no worker go that still
 * answers something, and a silent catalog would keep the old version. An answer that has begun comes to its end.
 */
async function unlessReplaced(answer: Promise<Response>) {
  let giveUp!: (why: Error) => void;
  const replaced = new Promise<never>((_, reject) => (giveUp = reject));
  waiting.add(giveUp);
  try {
    return await Promise.race([answer, replaced]);
  } finally {
    waiting.delete(giveUp);
  }
}

/** The network first; what the catalog once said stands in when it says nothing in time. */
async function catalog(event: FetchEvent): Promise<Response> {
  const { request } = event;
  /** Passed on, too: that a file is gone, and all that a person gets who opens the address, such as a login page */
  const isAnswer = (answer: Response) =>
    isOfCatalog(answer) || answer.status === 404 || request.mode === "navigate";
  const kept = () => found(caches.match(request, { cacheName: CATALOG }));
  const fresh = unlessReplaced(fetch(request));
  event.waitUntil(
    fresh.then(
      async (answer) => {
        if (!isOfCatalog(answer)) return;
        // Whole before anything is touched, and put before the old one goes: no network, no room, and it stays.
        const body = await answer.clone().blob();
        const cache = await caches.open(CATALOG);
        await cache.put(request, anew(body, answer));
        // WebKit leaves an answer that is put again at its old place, but the order says what was read last.
        if ((await cache.keys()).at(-1)?.url !== request.url) {
          await cache.delete(request);
          await cache.put(request, anew(body, answer));
        }
        const old = (await cache.keys()).slice(0, -CATALOG_ANSWERS);
        await Promise.all(old.map((one) => cache.delete(one)));
      },
      () => {},
    ),
  );
  try {
    const answer = await Promise.race([fresh, late()]);
    if (answer && isAnswer(answer)) return answer;
    return (await kept()) ?? (await fresh);
  } catch (error) {
    const answer = await kept();
    if (answer) return answer;
    throw error;
  }
}

self.addEventListener("install", (event) => event.waitUntil(fillAll()));

self.addEventListener("activate", (event) => event.waitUntil(clearWorkbox()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, hostname, pathname } = new URL(request.url);
  if (request.method !== "GET") return;
  // Chrome lets a page of the web ask the person whether it may reach their computer; a worker it refuses unasked.
  if (isThisComputer(hostname) && !isThisComputer(self.location.hostname))
    return;
  if (pathname.includes("/catalog/")) return event.respondWith(catalog(event));
  const isHere = origin === self.location.origin;
  if (isHere && (files.has(pathname) || pathname.includes("/assets/")))
    return event.respondWith(file(request));
  if (request.mode === "navigate")
    return event.respondWith(
      addresses.has(pathname) ? page(event) : elsewhere(event),
    );
  // A catalog of the user's own, at whatever address: the app itself asks for nothing else like this.
  if (!request.destination && request.cache === "no-cache")
    event.respondWith(catalog(event));
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.registration.active?.postMessage({ type: "REPLACED" });
    void self.skipWaiting();
  }
  if (event.data?.type === "REPLACED")
    setTimeout(() => {
      for (const giveUp of waiting) giveUp(new Error("Another version"));
    }, LAST_PATIENCE);
  // The page has its first picture: time to look after what is missing or over.
  if (event.data?.type === "STARTED") {
    const isOf = start?.page === (event.source as Client | null)?.id;
    event.ports[0]?.postMessage(isOf ? start!.times : null);
    event.waitUntil(Promise.allSettled([fillAll(), clearOld()]));
  }
});
