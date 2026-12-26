import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { watchParts } from "./missing-parts";

const MINUTE = 60_000;
const page = (script: string) =>
  new Response(`<script type="module" src="${script}"></script>`);

let isAtRest = true;
const onMissed = vi.fn<Parameters<typeof watchParts>[0]["onMissed"]>();
const reload = vi.fn();
const ask = vi.fn<typeof fetch>();
let stored: Record<string, string>;

/** All that a page gives it */
beforeEach(() => {
  vi.useFakeTimers();
  isAtRest = true;
  stored = {};
  const window = new EventTarget();
  for (const [name, value] of Object.entries({
    addEventListener: window.addEventListener.bind(window),
    dispatchEvent: window.dispatchEvent.bind(window),
    document: { querySelector: () => ({ getAttribute: () => "/a.js" }) },
    location: { pathname: "/" },
    sessionStorage: {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, text: string) => void (stored[key] = text),
    },
    fetch: ask,
  }))
    vi.stubGlobal(name, value);
  ask.mockImplementation(async () => page("/b.js"));
  watchParts({ onMissed, isAtRest: () => isAtRest, reload });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const miss = async (part = "/b.js") => {
  const payload = new TypeError(`no ${part}`);
  dispatchEvent(Object.assign(new Event("vite:preloadError"), { payload }));
  await vi.advanceTimersByTimeAsync(0);
};

test("the page is loaded anew where the server has another version, at most once a minute", async () => {
  await miss();
  expect(reload).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(MINUTE - 1000);
  await miss();
  expect(reload).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(2000);
  await miss();
  expect(reload).toHaveBeenCalledTimes(2);
});

test.each<[string, () => Promise<Response>]>([
  ["does not answer", () => Promise.reject(new TypeError("offline"))],
  ["answers with an error", async () => new Response("", { status: 502 })],
  ["has this version, too", async () => page("/a.js")],
  [
    "is behind a login page",
    async () => new Response("<title>Free Wi-Fi</title><form></form>"),
  ],
])("not where the server %s", async (_, answer) => {
  ask.mockImplementation(answer);
  await miss();
  expect(reload).not.toHaveBeenCalled();
  expect(stored).toEqual({});
});

test("not while something would be lost, nor if that begins while the server is asked", async () => {
  isAtRest = false;
  await miss();
  expect(ask).not.toHaveBeenCalled();
  isAtRest = true;
  ask.mockImplementation(async () => {
    isAtRest = false;
    return page("/b.js");
  });
  await miss();
  expect(ask).toHaveBeenCalledOnce();
  expect(reload).not.toHaveBeenCalled();
});

test("not without a memory of the last time: it might go on for ever", async () => {
  vi.stubGlobal("sessionStorage", undefined);
  await miss();
  expect(reload).not.toHaveBeenCalled();
});

test("it is said whether a press may have asked for the part, and whether it was missed before", async () => {
  await miss("/tip.js");
  dispatchEvent(new Event("pointerdown"));
  await miss("/tip.js");
  await miss("/tip.js");
  dispatchEvent(new Event("keydown"));
  await miss("/calendar.js");
  expect(onMissed.mock.calls).toEqual([
    [{ isPressed: false, isNew: true }],
    [{ isPressed: true, isNew: false }],
    [{ isPressed: false, isNew: false }],
    [{ isPressed: true, isNew: true }],
  ]);
});
