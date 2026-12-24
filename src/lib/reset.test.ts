import { afterEach, describe, expect, it, vi } from "vitest";
import { isLeaving, setLeaving } from "@/lib/refresh";
import {
  CATALOG_KEY,
  DATES_KEY,
  NOTES_KEY,
  PROFILES_KEY,
  SOURCES_KEY,
} from "@/lib/primitives/storage";
import { STORAGE_PARTS, dataParts, deleteData, resetAndReload } from "@/lib/reset";

function memoryStore(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
  };
}

describe("deleteData", () => {
  it("removes only the keys of the chosen parts", () => {
    const store = memoryStore({ [PROFILES_KEY]: "[]", [CATALOG_KEY]: "{}", [DATES_KEY]: "null" });
    expect(deleteData(["catalog"], store)).toBe(true);
    expect([...store.map.keys()]).toEqual([PROFILES_KEY, DATES_KEY]);
  });

  it("clears everything, leftovers included, when every part is chosen", () => {
    const store = memoryStore({ [PROFILES_KEY]: "[]", "tt.old.v0": "x" });
    expect(deleteData(dataParts, store)).toBe(true);
    expect(store.map.size).toBe(0);
  });

  it("leaves storage alone for the app files alone", () => {
    const store = memoryStore({ [PROFILES_KEY]: "[]" });
    expect(deleteData(["app"], store)).toBe(true);
    expect(store.map.size).toBe(1);
  });

  it("reports a refusal", () => {
    const store = {
      removeItem: () => {
        throw new Error("denied");
      },
      clear: () => {},
    };
    expect(deleteData(["profiles"], store)).toBe(false);
  });

  it("deletes the notes alone", () => {
    const store = memoryStore({ [PROFILES_KEY]: "[]", [NOTES_KEY]: '"x"' });
    expect(deleteData(["notes"], store)).toBe(true);
    expect([...store.map.keys()]).toEqual([PROFILES_KEY]);
  });

  it("drops the catalog cache with the settings: it may be another URL's", () => {
    expect(STORAGE_PARTS.settings).toContain(CATALOG_KEY);
  });

  it("drops the dates together with where they came from", () => {
    const store = memoryStore({ [DATES_KEY]: "{}", [SOURCES_KEY]: "{}", [NOTES_KEY]: '"x"' });
    expect(deleteData(["files"], store)).toBe(true);
    expect([...store.map.keys()]).toEqual([NOTES_KEY]);
  });
});

describe("resetAndReload", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLeaving(false);
  });

  it("deletes, empties the offline app files when chosen, then reloads", async () => {
    const reload = vi.fn();
    const unregister = vi.fn(async () => true);
    const deleted: string[] = [];
    vi.stubGlobal("location", { reload });
    vi.stubGlobal("navigator", {
      serviceWorker: { getRegistrations: async () => [{ unregister }] },
    });
    vi.stubGlobal("caches", {
      keys: async () => ["workbox-precache"],
      delete: async (key: string) => deleted.push(key) > 0,
    });
    localStorage.setItem(CATALOG_KEY, "{}");
    expect(await resetAndReload(["catalog", "app"])).toBe(true);
    expect(localStorage.getItem(CATALOG_KEY)).toBeNull();
    expect(unregister).toHaveBeenCalled();
    expect(deleted).toEqual(["catalog", "workbox-precache"]);
    expect(reload).toHaveBeenCalledOnce();
    expect(isLeaving()).toBe(true);
  });

  it("a worker another tab keeps alive gets the files back: it fills its cache on install only", async () => {
    const urls = ["https://x/index.html?__WB_REVISION__=1", "https://x/assets/a.js"];
    const held = new Map([
      ["catalog", ["https://x/catalog/index.json"]],
      ["workbox-precache-v2-https://x/", urls],
    ]);
    const told: unknown[] = [];
    const active = {
      postMessage: (message: unknown) => told.push({ message, left: [...held.keys()] }),
    };
    vi.stubGlobal("location", { reload: vi.fn() });
    vi.stubGlobal("navigator", {
      serviceWorker: { getRegistrations: async () => [{ active, unregister: async () => true }] },
    });
    vi.stubGlobal("caches", {
      keys: async () => [...held.keys()],
      open: async (key: string) => ({ keys: async () => held.get(key)?.map((url) => ({ url })) }),
      delete: async (key: string) => held.delete(key),
    });
    await resetAndReload(["app"]);
    const message = { type: "zeiteisen:refill", cache: "workbox-precache-v2-https://x/", urls };
    expect(told).toEqual([{ message, left: [] }]);
  });

  it("empties the service worker's catalog copies with the catalog or the settings only", async () => {
    vi.stubGlobal("location", { reload: vi.fn() });
    const drop = vi.fn(async () => true);
    vi.stubGlobal("caches", { delete: drop });
    await resetAndReload(["notes"]);
    expect(drop).not.toHaveBeenCalled();
    await resetAndReload(["settings"]);
    await resetAndReload(["catalog"]);
    expect(drop.mock.calls).toEqual([["catalog"], ["catalog"]]);
  });

  it("reloads nothing when the browser refuses", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { reload });
    const refuse = vi.spyOn(localStorage, "removeItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(await resetAndReload(["profiles"])).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(isLeaving()).toBe(false);
    refuse.mockRestore();
  });
});
