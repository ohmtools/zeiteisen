import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { watchParts } from "./missing-parts";

const MINUTE = 60_000;
const page = (script: string) =>
  new Response(`<script type="module" src="${script}"></script>`);

let isAtRest = true;
const onMissed = vi.fn<(isAskedFor: boolean) => void>();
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
    location: { pathname: "/", reload },
    sessionStorage: {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, text: string) => void (stored[key] = text),
    },
    fetch: ask,
  }))
    vi.stubGlobal(name, value);
  ask.mockImplementation(async () => page("/b.js"));
  watchParts({ onMissed, isAtRest: () => isAtRest });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const miss = async () => {
  dispatchEvent(new Event("vite:preloadError"));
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

test("it is said that a part was asked for, once for each press", async () => {
  await miss();
  dispatchEvent(new Event("pointerdown"));
  await miss();
  await miss();
  expect(onMissed.mock.calls).toEqual([[false], [true], [false]]);
});
