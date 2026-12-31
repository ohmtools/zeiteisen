import { beforeEach, describe, expect, it, vi } from "vitest";

import { PARTS, type Part } from "~/lib/backup/parts";
import { type Backup, backupIn, textsOf } from "~/lib/files/backup";
import {
  ACTIVE,
  CATALOG,
  CATALOG_URL,
  DATES,
  NOTES,
  PROFILES,
} from "~/lib/storage";

/** The storage of a browser, which can refuse and be full, and remembers which keys were taken away */
class FakeStorage {
  texts = new Map<string, string>();
  removed: string[] = [];
  /** In characters */
  limit = Infinity;
  refuses: (key: string, write: number) => boolean = () => false;
  private writes = 0;

  private ask(key: string) {
    this.writes++;
    if (this.refuses(key, this.writes)) throw new Error("refused");
  }
  getItem = (key: string) => this.texts.get(key) ?? null;
  setItem = (key: string, text: string) => {
    this.ask(key);
    const next = new Map(this.texts).set(key, text);
    if ([...next].flat().join("").length > this.limit) throw new Error("full");
    this.texts = next;
  };
  removeItem = (key: string) => {
    this.ask(key);
    if (this.texts.delete(key)) this.removed.push(key);
  };
  all = () => Object.fromEntries(this.texts);

  /** `Object.entries` of a browser's storage gives its keys and texts. */
  asBrowser = () =>
    new Proxy(this, {
      ownKeys: () => [...this.texts.keys()],
      getOwnPropertyDescriptor: (_, key) => ({
        configurable: true,
        enumerable: true,
        value: this.texts.get(String(key)),
      }),
      get: (_, key) =>
        this.texts.get(String(key)) ?? Reflect.get(this, key, this),
    });
}

const HOME = "https://example.org/";
const COPIES =
  '{"index":null,"files":{"locations.json":{"hash":"a","data":{}}}}';

const profilesNamed = (name: string, note = "") =>
  JSON.stringify([
    {
      name,
      locked: false,
      timetables: [
        {
          name: "T",
          origin: { kind: "local" },
          rejected: [note],
          subjects: { subjects: [], extra: [] },
        },
      ],
    },
  ]);

const BEFORE: Record<string, string> = {
  [PROFILES.key]: profilesNamed("Plan A"),
  [ACTIVE.key]: '"Plan A"',
  [DATES.key]: "null",
  "tt.locations.v1": '{"locations":[]}',
  "tt.degrees.v1": "[]",
  "tt.sources.v1": '{"dates":null,"datesManual":true}',
  "tt.catalogmode.v1": '"auto"',
  [CATALOG_URL.key]: "null",
  [NOTES.key]: '"Blatt 3"',
  [CATALOG.key]: COPIES,
};

const without = (texts: Record<string, string>, ...keys: string[]) =>
  Object.fromEntries(
    Object.entries(texts).filter(([key]) => !keys.includes(key)),
  );

const backup = (texts: Record<string, string> = {}): Backup => {
  const all: Record<string, string> = {
    [PROFILES.key]: profilesNamed("Neu"),
    [ACTIVE.key]: '"Neu"',
    ...texts,
  };
  return backupIn((key) => all[key] ?? null);
};

let storage: FakeStorage;
let cacheNames: Set<string>;
const unregister = vi.fn(async () => true);
/** Of another app below the same address */
const unregisterOther = vi.fn(async () => true);
const reload = vi.fn();
const server =
  vi.fn<(address: string, how: RequestInit) => Promise<{ ok: boolean }>>();
const body = { inert: false };
let state: typeof import("./backup");
let device: typeof import("~/lib/device");

const fill = (texts: Record<string, string>) => {
  storage.texts = new Map(Object.entries(texts));
};

/** The page, loaded anew: a storage that was closed is open again. */
async function open() {
  vi.resetModules();
  state = await import("./backup");
  device = await import("~/lib/device");
}

beforeEach(async () => {
  storage = new FakeStorage();
  fill(BEFORE);
  cacheNames = new Set(["catalog", "zeiteisen-1"]);
  vi.clearAllMocks();
  vi.stubGlobal("localStorage", storage.asBrowser());
  vi.stubGlobal("caches", {
    keys: async () => [...cacheNames],
    delete: async (name: string) => cacheNames.delete(name),
  });
  vi.stubGlobal("navigator", {
    serviceWorker: {
      getRegistrations: async () => [
        { scope: HOME, unregister },
        { scope: `${HOME}beta/`, unregister: unregisterOther },
      ],
    },
  });
  vi.stubGlobal("location", { href: `${HOME}s/`, reload });
  server.mockImplementation(async () => ({ ok: true }));
  vi.stubGlobal("fetch", server);
  body.inert = false;
  vi.stubGlobal("document", { body, activeElement: null });
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("addEventListener", vi.fn());
  await open();
});

const expectUntouched = (before: Record<string, string>) => {
  expect(storage.all()).toEqual(before);
  expect(storage.removed).toEqual([]);
  expect(reload).not.toHaveBeenCalled();
};

describe("restoring", () => {
  it("replaces all nine keys and starts anew", () => {
    const next = backup({ [NOTES.key]: '"neu"' });
    expect(state.restore(next)).toBe(true);
    expect(Object.keys(textsOf(next))).toHaveLength(9);
    expect(storage.all()).toEqual({ ...textsOf(next), [CATALOG.key]: COPIES });
    expect(reload).toHaveBeenCalledOnce();
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])(
    "with write %i refused all is as before, and no key was away in between",
    (n) => {
      storage.refuses = (_, write) => write === n;
      expect(state.restore(backup())).toBe(false);
      expectUntouched(BEFORE);
    },
  );

  it("without room for it all is as before, also a text that nobody can read", () => {
    const broken = { ...BEFORE, [DATES.key]: "{", [PROFILES.key]: "[{}" };
    fill(broken);
    storage.limit = 1000;
    const next = backup({ [NOTES.key]: JSON.stringify("x".repeat(1000)) });
    expect(state.restore(next)).toBe(false);
    expectUntouched(broken);
  });

  it("takes away again only what was not there before", () => {
    const few = without(BEFORE, NOTES.key, ACTIVE.key);
    fill(few);
    storage.limit = 1000;
    const next = backup({
      [PROFILES.key]: profilesNamed("Neu", "x".repeat(1000)),
    });
    expect(state.restore(next)).toBe(false);
    expect(storage.all()).toEqual(few);
    expect(storage.removed.toSorted()).toEqual([ACTIVE.key, NOTES.key]);
  });

  it("fits where the new data alone do: what shrinks is written first", () => {
    fill({ ...BEFORE, [NOTES.key]: JSON.stringify("x".repeat(2000)) });
    storage.limit = Object.entries(storage.all()).flat().join("").length + 100;
    const next = backup({
      [PROFILES.key]: profilesNamed("Neu", "y".repeat(1500)),
    });
    expect(state.restore(next)).toBe(true);
    expect(storage.getItem(PROFILES.key)).toContain("yyy");
  });

  it("fits where only the copies of a catalog that is left take the room", () => {
    const files = { "locations.json": { hash: "a", data: "x".repeat(2000) } };
    fill({ ...BEFORE, [CATALOG.key]: JSON.stringify({ index: null, files }) });
    storage.limit = Object.entries(storage.all()).flat().join("").length + 100;
    const next = backup({
      [CATALOG_URL.key]: '"https://catalog.example.org/"',
      [PROFILES.key]: profilesNamed("Neu", "y".repeat(1500)),
    });
    expect(state.restore(next)).toBe(true);
    expect(storage.getItem(PROFILES.key)).toContain("yyy");
  });

  it("with one key refused on the way back the others are back", () => {
    let isGoingBack = false;
    storage.refuses = (key) => {
      if (key === PROFILES.key) isGoingBack = true;
      return isGoingBack && [PROFILES.key, NOTES.key].includes(key);
    };
    // The profiles grow most, so they are the last.
    const next = backup({
      [PROFILES.key]: profilesNamed("Neu", "y".repeat(1500)),
    });
    expect(state.restore(next)).toBe(false);
    expect(storage.all()).toEqual({ ...BEFORE, [NOTES.key]: '""' });
  });

  it.each([
    [CATALOG_URL.key, '"https://catalog.example.org/"'],
    ["tt.catalogmode.v1", '"ignore"'],
  ])("with another %s empties the copies of the catalog", (key, text) => {
    expect(state.restore(backup({ [key]: text }))).toBe(true);
    expect(CATALOG.read(storage.getItem(CATALOG.key))).toEqual({
      index: null,
      files: {},
    });
    expect(cacheNames).not.toContain("catalog");
  });

  it("keeps the copies of the same catalog, so that rooms have names offline", () => {
    state.restore(backup({ "tt.catalogmode.v1": '"freeze"' }));
    expect(storage.getItem(CATALOG.key)).toBe(COPIES);
    expect(cacheNames).toContain("catalog");
  });

  it("counts also if the copies cannot be emptied", () => {
    vi.stubGlobal("caches", undefined);
    storage.refuses = (key) => key === CATALOG.key;
    const next = backup({ "tt.catalogmode.v1": '"ignore"' });
    expect(state.restore(next)).toBe(true);
    expect(storage.getItem(ACTIVE.key)).toBe('"Neu"');
    expect(reload).toHaveBeenCalledOnce();
  });

  it("lets nothing be written until the app starts anew, but after a refusal it does", () => {
    storage.refuses = (key) => key === NOTES.key;
    expect(state.restore(backup())).toBe(false);
    storage.refuses = () => false;
    expect(device.storeText(CATALOG.key, "came")).toBe(true);
    expect(storage.getItem(CATALOG.key)).toBe("came");

    expect(state.restore(backup())).toBe(true);
    device.storeText(CATALOG.key, "came late");
    device.storeTogether({ [NOTES.key]: '"alt"' });
    expect(storage.getItem(CATALOG.key)).toBe("came");
    expect(storage.getItem(NOTES.key)).toBe('""');
  });
});

describe("deleting", () => {
  const remove = (...parts: Part[]) => state.remove(new Set(parts));

  it("takes what was chosen and nothing else", async () => {
    expect(await remove("notes")).toBe("done");
    expect(storage.all()).toEqual(without(BEFORE, NOTES.key));
    expect(cacheNames).toContain("catalog");
    expect(unregister).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledOnce();
    device.storeText(NOTES.key, '"alt"');
    expect(storage.getItem(NOTES.key)).toBeNull();
  });

  it.each(["catalogCopies", "settings"] as const)(
    "with %s the worker's copies of the catalog go",
    async (part) => {
      await remove(part);
      expect(storage.getItem(CATALOG.key)).toBeNull();
      expect([...cacheNames]).toEqual(["zeiteisen-1"]);
    },
  );

  it("with the address of one's own catalog its dates go, as with every change of the address", async () => {
    const semester = {
      year: 2026,
      lectureStart: "2026-10-05",
      lectureEnd: "2027-01-22",
      events: [],
    };
    fill({
      ...BEFORE,
      [CATALOG_URL.key]: '"https://catalog.example.org/"',
      [DATES.key]: JSON.stringify(semester),
      "tt.sources.v1":
        '{"dates":{"path":"dates.json","hash":"a"},"datesManual":false}',
    });
    expect(DATES.read(storage.getItem(DATES.key))).not.toBeNull();
    expect(await remove("settings")).toBe("done");
    expect(DATES.read(storage.getItem(DATES.key))).toBeNull();
  });

  it.each([
    ["the app's catalog", "null", '{"path":"dates.json","hash":"a"}', false],
    ["the user", '"https://catalog.example.org/"', "null", true],
  ])("dates of %s stay", async (_, address, dates, isManual) => {
    const texts = {
      ...BEFORE,
      [CATALOG_URL.key]: address,
      [DATES.key]: "{}",
      "tt.sources.v1": `{"dates":${dates},"datesManual":${isManual}}`,
    };
    fill(texts);
    await remove("settings");
    expect(storage.getItem(DATES.key)).toBe("{}");
    expect(storage.getItem("tt.sources.v1")).toBe(texts["tt.sources.v1"]);
  });

  it("leaves the storage as it is, and open, if only the app's files go", async () => {
    await remove("appFiles");
    expect(storage.all()).toEqual(BEFORE);
    expect([...cacheNames]).toEqual([]);
    expect(unregister).toHaveBeenCalledOnce();
    expect(unregisterOther).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledOnce();
    device.storeText(NOTES.key, '"noch getippt"');
    expect(storage.getItem(NOTES.key)).toBe('"noch getippt"');
  });

  it.each([
    ["fails", () => Promise.reject(new Error("no network"))],
    ["is not the app's", async () => ({ ok: false })],
  ])(
    "leaves everything where the server's answer %s: the app could not start",
    async (_, answer) => {
      server.mockImplementation(answer);
      expect(await remove("notes", "appFiles")).toBe("noServer");
      expectUntouched(BEFORE);
      expect(cacheNames.size).toBe(2);
      expect(unregister).not.toHaveBeenCalled();
      expect(body.inert).toBe(false);
    },
  );

  it("takes the app's files also where the server refuses a HEAD", async () => {
    server.mockImplementation(async (_, { method = "GET" }) => ({
      ok: method === "GET",
    }));
    expect(await remove("appFiles")).toBe("done");
    expect(unregister).toHaveBeenCalledOnce();
  });

  it("lets nothing be used from the press on, and tries again where the page does not come", async () => {
    vi.useFakeTimers();
    const removed = remove("notes", "appFiles");
    expect(body.inert).toBe(true);
    expect(await removed).toBe("done");
    expect(body.inert).toBe(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(reload).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("can be used again after a refusal", async () => {
    storage.refuses = () => true;
    expect(await remove("notes")).toBe("refused");
    expect(body.inert).toBe(false);
  });

  it("leaves another app below the same address its files", async () => {
    const others = [`a-precache-1-${HOME}beta/`, "b-precache-https://b.org/b/"];
    cacheNames = new Set([...cacheNames, `a-precache-1-${HOME}`, ...others]);
    await remove("appFiles");
    expect([...cacheNames]).toEqual(others);
  });

  it("empties a storage that is full of broken texts and unknown keys", async () => {
    const broken = Object.keys(BEFORE).map((key) => [key, "{"]);
    fill({ ...Object.fromEntries(broken), "tt.other": "x", foreign: "" });
    storage.limit = 0;
    await remove(...PARTS.filter((part) => part !== "appFiles"));
    expect(storage.all()).toEqual({});
  });

  it("brings back all that had gone if one key is refused", async () => {
    storage.refuses = (key) => key === ACTIVE.key;
    expect(await remove("profiles", "notes", "appFiles")).toBe("refused");
    expect(storage.all()).toEqual(BEFORE);
    expect(cacheNames.size).toBe(2);
    expect(reload).not.toHaveBeenCalled();
  });

  it("stores what the browser refused before, now that there is room", async () => {
    const files = { "locations.json": { hash: "a", data: "x".repeat(2000) } };
    fill({ ...BEFORE, [CATALOG.key]: JSON.stringify({ index: null, files }) });
    storage.limit = Object.entries(storage.all()).flat().join("").length + 10;
    const { createStored } = await import("./stored");
    const notes = createStored(NOTES);
    expect(notes.change(() => "Blatt 3 und 4, Fragen dazu")).toBe(false);
    expect(await remove("catalogCopies")).toBe("done");
    expect(NOTES.read(storage.getItem(NOTES.key))).toBe(
      "Blatt 3 und 4, Fragen dazu",
    );
  });

  it("goes on while something that the browser refused still finds no room, without what was deleted", async () => {
    storage.limit = Object.entries(storage.all()).flat().join("").length;
    const { createStored, heldText } = await import("./stored");
    const { flush } = await import("solid-js");
    const url = createStored(CATALOG_URL);
    url.change(() => "https://catalog.example.org/");
    storage.limit = Object.entries(storage.all()).flat().join("").length;
    const long = "Blatt 3 und 4, Fragen dazu. ".repeat(100);
    expect(createStored(NOTES).change(() => long)).toBe(false);
    expect(await remove("settings")).toBe("unstored");
    expect(NOTES.read(heldText(NOTES.key))).toBe(long);
    expect(reload).not.toHaveBeenCalled();
    flush();
    expect(url.value()).toBeNull();
    storage.limit = Infinity;
    url.change(() => "https://other.example.org/");
    expect(NOTES.read(storage.getItem(NOTES.key))).toBe(long);
  });

  it("does not store what goes, also if the browser refused it before", async () => {
    storage.limit = 0;
    const { createStored } = await import("./stored");
    createStored(NOTES).change(() => "Blatt 3 und 4, Fragen dazu");
    storage.limit = Infinity;
    expect(await remove("notes")).toBe("done");
    expect(storage.getItem(NOTES.key)).toBeNull();
  });

  const fail = () => {
    throw new Error("no");
  };
  it.each([
    ["are missing", undefined],
    ["throw", { keys: fail, delete: fail, getRegistrations: fail }],
  ])("takes the rest also where caches and workers %s", async (_, broken) => {
    vi.stubGlobal("caches", broken);
    vi.stubGlobal("navigator", { serviceWorker: broken });
    expect(await remove(...PARTS)).toBe("done");
    expect(storage.all()).toEqual({});
    expect(reload).toHaveBeenCalledOnce();
  });

  it("starts anew also where the browser's store for files never answers", async () => {
    vi.useFakeTimers();
    const hang = () => new Promise(() => {});
    vi.stubGlobal("caches", { keys: hang, delete: hang });
    void remove(...PARTS);
    await vi.advanceTimersByTimeAsync(20_000);
    vi.useRealTimers();
    expect(storage.all()).toEqual({});
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe("saving", () => {
  it("holds what can be read, for an app that cannot start also what cannot", () => {
    vi.useFakeTimers({ now: new Date(2026, 9, 21, 23, 30) });
    fill({ ...BEFORE, [NOTES.key]: "3", [DATES.key]: "{" });
    const saved = state.heldBackup();
    expect(saved.name).toBe("zeiteisen-2026-10-21.backup");
    expect(JSON.parse(saved.text)).toMatchObject({
      profiles: [{ name: "Plan A" }],
      dates: null,
      notes: "",
    });
    const broken = state.brokenBackup();
    expect(broken.name).toBe(saved.name);
    expect(JSON.parse(broken.text)).toMatchObject({
      profiles: [{ name: "Plan A" }],
      dates: "{",
      notes: 3,
    });
    vi.useRealTimers();
  });
});

describe("without access to the storage", () => {
  beforeEach(() => vi.stubGlobal("localStorage", undefined));

  it("restoring says no", () => {
    expect(state.restore(backup())).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("deleting says no, part by part and all at once", async () => {
    expect(await state.remove(new Set(["notes"]))).toBe("refused");
    expect(await state.remove(new Set(PARTS))).toBe("refused");
    expect(reload).not.toHaveBeenCalled();
  });
});
