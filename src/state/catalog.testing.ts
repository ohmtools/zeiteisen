import { createRoot, flush } from "solid-js";
import { vi } from "vitest";

import { hashOf, hashOfRaw } from "~/lib/model/hash";
import { lessonsIn } from "~/lib/model/testing";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { DATES, type Form, NOTES } from "~/lib/storage";

import { type CatalogState, createCatalog } from "./catalog";
import { createOwnFiles, type OwnFiles } from "./own-files";
import { createStored, type Stored } from "./stored";
import { hearStorage } from "./storage.testing";

type Files = Record<string, unknown>;

const KINDS = {
  "dates.json": "dates",
  "locations.json": "locations",
} as Record<string, string>;

/** The index that belongs to these files */
export const indexFor = (files: Files) => ({
  version: 1,
  files: Object.entries(files).map(([path, data]) => {
    const isTimetable = path.startsWith("timetables/");
    return {
      path,
      kind: KINDS[path] ?? (isTimetable ? "timetables" : "degrees"),
      hash: isTimetable
        ? hashOf(lessonsIn(data as unknown[]))
        : hashOfRaw(data),
    };
  }),
});

/** Catalogs by their addresses. What is held back is answered once it is let go. */
export function createServer(app: Files) {
  const catalogs: Record<string, Files> = {
    [new URL("/catalog/", location.href).href]: {},
  };
  const [ofApp] = Object.keys(catalogs);
  const asked: string[] = [];
  let isHolding: (path: string) => boolean = () => false;
  let waiting: (() => void)[] = [];

  const serve = (files: Files, address = ofApp, index = indexFor(files)) =>
    void (catalogs[address] = { "index.json": index, ...files });
  serve(app);

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    const address = Object.keys(catalogs).find((one) => url.startsWith(one));
    const path = decodeURIComponent(url.slice(address?.length));
    // What the server has now, however late the answer comes
    const data = address && catalogs[address][path];
    asked.push(path);
    if (isHolding(path))
      await new Promise<void>((done) => void waiting.push(done));
    if (data === undefined) throw new TypeError("no answer");
    return { ok: true, json: async () => structuredClone(data) } as Response;
  });

  return {
    asked,
    serve,
    /** None of its files comes. */
    fail: (address = ofApp) => void (catalogs[address] = {}),
    hold: (path: string) => void (isHolding = (asked) => asked === path),
    async letGo() {
      isHolding = () => false;
      for (const answer of waiting) answer();
      waiting = [];
      await settled();
    },
  };
}

/** Everything that was answered has been taken in. */
export async function settled() {
  for (let round = 0; round < 3; round++) {
    await new Promise((done) => setTimeout(done));
    flush();
  }
}

export interface Tab {
  catalog: CatalogState;
  dates: Stored<Semester | null>;
  own: OwnFiles;
}

let ends: (() => void)[] = [];
export function openTab(timetables: Timetable[] = []): Tab {
  const tab = createRoot((end) => {
    ends.push(end);
    const dates = createStored(DATES);
    const own = createOwnFiles();
    return {
      dates,
      own,
      catalog: createCatalog({ dates, own, timetables: () => timetables }),
    };
  });
  flush();
  return tab;
}

export function closeTabs() {
  for (const end of ends) end();
  ends = [];
  // What was refused is held for the whole page, until a write works.
  vi.mocked(Storage.prototype.setItem).mockRestore?.();
  createRoot((end) => {
    ends = [end];
    return createStored(NOTES);
  }).change((now) => `${now}.`);
  ends.pop()?.();
  localStorage.clear();
}

export const storedIn = <T>({ key, read }: Form<T>) =>
  read(localStorage.getItem(key));

/** Another tab stores something. Its event may come later than an answer. */
export function byAnotherTab<T>({ key, write }: Form<T>, value: T) {
  localStorage.setItem(key, write(value));
  return () => {
    hearStorage(key);
    flush();
  };
}

/** The browser refuses to write these keys, or all of them. */
export function refuse(...keys: string[]) {
  const { setItem } = Storage.prototype;
  return vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key,
    text,
  ) {
    if (!keys.length || keys.includes(key)) throw new Error("refused");
    setItem.call(this, key, text);
  });
}
