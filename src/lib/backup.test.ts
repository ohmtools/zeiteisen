import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { restoreBackup } from "@/lib/backup";
import { emptyCatalogCache } from "@/lib/primitives/catalog";
import { profile, subject, timetable } from "@/lib/primitives/fixtures.test-util";
import {
  loadBackup,
  loadCatalogCache,
  NOTES_KEY,
  saveBackup,
  saveCatalogCache,
  saveNotes,
  saveProfiles,
  type Backup,
} from "@/lib/primitives/storage";
import { isLeaving, setLeaving } from "@/lib/refresh";

const cachedCatalog = {
  ...emptyCatalogCache,
  files: { "locations.json": { hash: "h", data: { locations: [] } } },
};
const reload = vi.fn();
const dropResponses = vi.fn(async () => true);
let onDevice: Backup;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("location", { reload });
  vi.stubGlobal("caches", { delete: dropResponses });
  saveBackup({ ...loadBackup(), profiles: [profile("Old", [])], active: "Old", notes: "old" });
  saveCatalogCache(cachedCatalog);
  onDevice = loadBackup();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  reload.mockClear();
  dropResponses.mockClear();
  setLeaving(false);
});

function charactersStored(except?: string): number {
  return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)
    .filter((key) => key !== except)
    .reduce((sum, key) => sum + localStorage.getItem(key)!.length, 0);
}

function limitStorage(characters: number) {
  const write = localStorage.setItem.bind(localStorage);
  vi.spyOn(localStorage, "setItem").mockImplementation((key, value) => {
    if (charactersStored(key) + value.length > characters) throw new Error("quota");
    write(key, value);
  });
}

test("a restore replaces the data, then reloads: every hook read its state on the first render", () => {
  const backup = { ...onDevice, profiles: [profile("New", [])], active: "New", notes: "new" };
  expect(restoreBackup(backup)).toBe(true);
  expect(loadBackup()).toEqual(backup);
  expect(loadCatalogCache()).toEqual(cachedCatalog);
  expect(dropResponses).not.toHaveBeenCalled();
  expect(reload).toHaveBeenCalledOnce();
});

test("no catalog refresh lands between a restore and its reload", () => {
  expect(restoreBackup(onDevice)).toBe(true);
  expect(isLeaving()).toBe(true);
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
  expect(isLeaving()).toBe(false);
});

test("a full storage puts everything back, even what the new data left no room for", () => {
  localStorage.clear();
  limitStorage(10_000);
  const sized = (name: string, size: number) =>
    profile(name, [timetable("BEI3", [subject("M1", { note: "x".repeat(size) })])]);
  saveBackup({ ...onDevice, profiles: [sized("Old", 6_000)], notes: "n".repeat(2_000) });
  const before = loadBackup();
  const storedInTheWay = { locations: [{ code: "x".repeat(4_000) }] };
  const backup = {
    ...before,
    profiles: [sized("New", 10)],
    locations: storedInTheWay,
    notes: "o".repeat(7_000),
  };
  expect(restoreBackup(backup)).toBe(false);
  expect(loadBackup()).toEqual(before);
});

test("a full storage gets back exactly the keys it had, no room needed for missing ones", () => {
  localStorage.clear();
  const old = profile("Old", [timetable("BEI3", [subject("M1", { note: "x".repeat(2_000) })])]);
  saveProfiles([old]);
  saveNotes("short");
  const before = loadBackup();
  limitStorage(charactersStored());
  const backup = { ...before, profiles: [profile("New", [])], notes: "n".repeat(9_000) };
  expect(restoreBackup(backup)).toBe(false);
  expect(loadBackup()).toEqual(before);
  expect(localStorage.length).toBe(2);
});

test("a refused restore never lets a key vanish on the way: another tab would save its defaults over it", () => {
  const texts = () =>
    Object.fromEntries(
      Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).map((key) => [
        key,
        localStorage.getItem(key),
      ]),
    );
  const before = texts();
  const backup = { ...onDevice, profiles: [profile("New", [])], active: "New", notes: "new" };
  const write = localStorage.setItem.bind(localStorage);
  const remove = vi.spyOn(localStorage, "removeItem");
  const writesOfOneRestore = 9;
  for (let refused = 1; refused <= writesOfOneRestore; refused++) {
    let count = 0;
    vi.spyOn(localStorage, "setItem").mockImplementation((key, value) => {
      count++;
      if (count === refused) throw new Error("quota");
      write(key, value);
    });
    expect(restoreBackup(backup)).toBe(false);
    expect(texts()).toEqual(before);
  }
  expect(remove).not.toHaveBeenCalled();
});

test("a backup reading another catalog, or none, drops the cached one", () => {
  for (const other of [
    { catalogUrl: "https://example.org/catalog/" },
    { catalogMode: "ignore" as const },
  ]) {
    saveCatalogCache(cachedCatalog);
    expect(restoreBackup({ ...onDevice, ...other })).toBe(true);
    expect(loadCatalogCache()).toEqual(emptyCatalogCache);
    expect(dropResponses).toHaveBeenLastCalledWith("catalog");
    saveBackup(onDevice);
  }
});
