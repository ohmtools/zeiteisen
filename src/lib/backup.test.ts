import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { restoreBackup } from "@/lib/backup";
import { emptyCatalogCache } from "@/lib/primitives/catalog";
import { profile } from "@/lib/primitives/fixtures.test-util";
import {
  loadBackup,
  loadCatalogCache,
  NOTES_KEY,
  saveBackup,
  saveCatalogCache,
  type Backup,
} from "@/lib/primitives/storage";

const cachedCatalog = {
  ...emptyCatalogCache,
  files: { "locations.json": { hash: "h", data: { locations: [] } } },
};
const reload = vi.fn();
let onDevice: Backup;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("location", { reload });
  saveBackup({ ...loadBackup(), profiles: [profile("Old", [])], active: "Old", notes: "old" });
  saveCatalogCache(cachedCatalog);
  onDevice = loadBackup();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  reload.mockClear();
});

test("a restore replaces the data, then reloads: every hook read its state on the first render", () => {
  const backup = { ...onDevice, profiles: [profile("New", [])], active: "New", notes: "new" };
  expect(restoreBackup(backup)).toBe(true);
  expect(loadBackup()).toEqual(backup);
  expect(loadCatalogCache()).toEqual(cachedCatalog);
  expect(reload).toHaveBeenCalledOnce();
});

test("a refused write puts everything back, so the running page and storage agree", () => {
  const write = localStorage.setItem.bind(localStorage);
  vi.spyOn(localStorage, "setItem").mockImplementation((key, value) => {
    if (key === NOTES_KEY && value.includes("new")) throw new Error("full");
    write(key, value);
  });
  const backup = { ...onDevice, profiles: [profile("New", [])], active: "New", notes: "new" };
  expect(restoreBackup(backup)).toBe(false);
  expect(loadBackup()).toEqual(onDevice);
  expect(reload).not.toHaveBeenCalled();
});

test("a backup reading another catalog, or none, drops the cached one", () => {
  for (const other of [
    { catalogUrl: "https://example.org/catalog/" },
    { catalogMode: "ignore" as const },
  ]) {
    saveCatalogCache(cachedCatalog);
    expect(restoreBackup({ ...onDevice, ...other })).toBe(true);
    expect(loadCatalogCache()).toEqual(emptyCatalogCache);
    saveBackup(onDevice);
  }
});
