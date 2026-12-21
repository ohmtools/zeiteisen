import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { restoreBackup } from "@/lib/backup";
import { profile, subject, timetable } from "@/lib/primitives/fixtures.test-util";
import {
  loadBackup,
  loadCatalogCache,
  loadNotes,
  loadProfiles,
  saveCatalogCache,
  saveNotes,
  saveProfiles,
} from "@/lib/primitives/storage";
import { isLeaving, setLeaving } from "@/lib/refresh";

// A browser that stores up to `size` characters.
function limitStorage(size: number) {
  const write = localStorage.setItem.bind(localStorage);
  const sizes = new Map<string, number>();
  vi.spyOn(localStorage, "setItem").mockImplementation((key, value) => {
    const others = [...sizes].filter(([held]) => held !== key).map(([, length]) => length);
    if (others.reduce((sum, length) => sum + length, value.length) > size) throw new Error("quota");
    sizes.set(key, value.length);
    write(key, value);
  });
}

const reload = vi.fn();
const dropped = vi.fn(async () => true);
const sized = (name: string, size: number) =>
  profile(name, [timetable("BEI3", [subject("M1", { note: "x".repeat(size) })])]);

beforeEach(() => {
  reload.mockClear();
  dropped.mockClear();
  localStorage.clear();
  vi.stubGlobal("location", { reload });
  vi.stubGlobal("caches", { delete: dropped });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setLeaving(false);
});

it("puts everything back when the browser refuses, however the sizes differ", () => {
  limitStorage(10_000);
  saveProfiles([sized("Mine", 6_000)]);
  saveNotes("n".repeat(2_000));
  const backup = {
    ...loadBackup(),
    profiles: [sized("Other", 10)],
    // Stored, and in the way of the old profiles until it is gone again.
    locations: { locations: [{ code: "x".repeat(4_000) }] },
    // Refused.
    notes: "o".repeat(7_000),
  };
  expect(restoreBackup(backup)).toBe(false);
  expect(loadProfiles().map((one) => one.name)).toEqual(["Mine"]);
  expect(loadNotes()).toBe("n".repeat(2_000));
  expect(loadBackup().locations).toBeNull();
  expect(reload).not.toHaveBeenCalled();
  expect(isLeaving()).toBe(false);
});

it("restores, reloads and lets no catalog refresh land meanwhile", () => {
  saveProfiles([sized("Mine", 10)]);
  expect(restoreBackup({ ...loadBackup(), profiles: [sized("Other", 10)] })).toBe(true);
  expect(loadProfiles().map((one) => one.name)).toEqual(["Other"]);
  expect(reload).toHaveBeenCalledOnce();
  expect(isLeaving()).toBe(true);
  // The same catalog: its copies stay.
  expect(dropped).not.toHaveBeenCalled();
});

it("drops the old catalog, the service worker's copies too, for another URL or ignore", () => {
  const cache = { index: { version: 1 as const, files: [] }, files: {} };
  for (const change of [
    { catalogUrl: "https://example.org/catalog/" },
    { catalogUrl: null, catalogMode: "ignore" as const },
  ]) {
    saveCatalogCache(cache);
    restoreBackup({ ...loadBackup(), ...change });
    expect(loadCatalogCache().index).toBeNull();
  }
  expect(dropped.mock.calls).toEqual([["catalog"], ["catalog"]]);
});
