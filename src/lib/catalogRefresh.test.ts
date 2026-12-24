import { afterEach, describe, expect, it, vi } from "vitest";
import {
  catalogReach,
  readCatalog,
  readDates,
  type CatalogFindings,
  type CatalogNow,
} from "@/lib/catalogRefresh";
import {
  emptyCatalogCache,
  emptySources,
  type CatalogIndex,
  type FetchJson,
} from "@/lib/primitives/catalog";
import { fakeCatalog } from "@/lib/primitives/fixtures.test-util";
import type { SemesterDates } from "@/lib/primitives/meta";
import { saveCatalogUrl } from "@/lib/primitives/storage";
import { shortHash } from "@/lib/primitives/subject";

const DATES: SemesterDates = {
  year: 2026,
  lectureStart: "2026-10-05",
  lectureEnd: "2027-01-22",
  events: [],
};
const LOCATIONS = { locations: [{ code: "KA", name: "Keßlerplatz" }] };
const FILES = { "locations.json": LOCATIONS, "dates.json": DATES };

const { catalog } = fakeCatalog(FILES, {
  "locations.json": shortHash(LOCATIONS),
  "dates.json": shortHash(DATES),
});
const index: CatalogIndex = catalog.index!;
const datesEntry = catalog.dates!;
const answers = { "index.json": index, ...FILES };

function reading(patch: Partial<CatalogNow> = {}, files: Record<string, unknown> = answers) {
  const now: CatalogNow = {
    mode: "auto",
    fetchJson: async (path) => files[path],
    sources: emptySources,
    cache: emptyCatalogCache,
    ...patch,
  };
  const found = {
    onAnswer: vi.fn<CatalogFindings["onAnswer"]>(),
    onIndex: vi.fn<CatalogFindings["onIndex"]>(),
    onCache: vi.fn<CatalogFindings["onCache"]>(),
    onDates: vi.fn<CatalogFindings["onDates"]>(),
  };
  const run = (cancelled = () => false) => readCatalog(() => now, cancelled, found);
  return { now, found, run };
}

afterEach(() => {
  localStorage.clear();
});

describe("readCatalog", () => {
  it("hands over the index, the files and, for the first time without a word, the dates", async () => {
    const { found, run } = reading();
    await run();
    expect(found.onAnswer).toHaveBeenCalledWith(true);
    expect(found.onIndex).toHaveBeenCalledWith(index);
    const [cache, before] = found.onCache.mock.calls[0];
    expect(cache.files["locations.json"].data).toEqual(LOCATIONS);
    expect(before).toBe(emptyCatalogCache);
    expect(found.onDates).toHaveBeenCalledWith(DATES, datesEntry, { quiet: true });
  });

  it("says that newer dates came, and leaves current ones alone", async () => {
    const older = { ...emptySources, dates: { path: "dates.json", hash: "old" } };
    const newer = reading({ sources: older });
    await newer.run();
    expect(newer.found.onDates).toHaveBeenCalledWith(DATES, datesEntry, { quiet: false });
    const { path, hash } = datesEntry;
    const same = reading({ sources: { ...emptySources, dates: { path, hash } } });
    await same.run();
    expect(same.found.onDates).not.toHaveBeenCalled();
  });

  it("only says so when the catalog does not answer", async () => {
    const { found, run } = reading({}, {});
    await run();
    expect(found.onAnswer).toHaveBeenCalledWith(false);
    expect(found.onIndex).not.toHaveBeenCalled();
    expect(found.onCache).not.toHaveBeenCalled();
  });

  it("keeps the files as they are while the catalog is frozen", async () => {
    const files = { "locations.json": { hash: "old", data: { locations: [] } } };
    const { found, run } = reading({ mode: "freeze", cache: { index, files } });
    await run();
    expect(found.onCache.mock.calls[0][0].files["locations.json"]).toEqual(files["locations.json"]);
  });

  it("hands over nothing once it is cancelled or another tab chose another catalog", async () => {
    const cancelled = reading();
    await cancelled.run(() => true);
    expect(cancelled.found.onAnswer).not.toHaveBeenCalled();
    const dropped = reading({
      fetchJson: async (path) => {
        saveCatalogUrl("https://example.org/catalog/");
        return answers[path as keyof typeof answers];
      },
    });
    await dropped.run();
    expect(dropped.found.onAnswer).not.toHaveBeenCalled();
  });

  it("installs no dates over the user's own, loaded during the download", async () => {
    // Too late for the cache, so the dates are asked for once more.
    let asked = 0;
    const slow = reading();
    slow.now.fetchJson = (async (path) => {
      if (path !== "dates.json") return answers[path as keyof typeof answers];
      if (++asked === 1) return undefined;
      slow.now.sources = { ...emptySources, datesManual: true };
      return DATES;
    }) satisfies FetchJson;
    await slow.run();
    expect(asked).toBe(2);
    expect(slow.found.onCache).toHaveBeenCalled();
    expect(slow.found.onDates).not.toHaveBeenCalled();
  });
});

it("dates that are not what the index announced are none", async () => {
  expect(await readDates(catalog, datesEntry)).toEqual(DATES);
  expect(await readDates(catalog, datesEntry, { ...DATES, year: 2025 })).toBeNull();
});

describe("catalogReach", () => {
  const url = "https://example.org/catalog/";

  it("waits until this very address has answered", () => {
    expect(catalogReach({ mode: "auto", url }, null, false)).toEqual({
      searching: true,
      answer: "waiting",
      unreachable: false,
    });
    expect(catalogReach({ mode: "auto", url }, { url: null, ok: true }, false).answer).toBe(
      "waiting",
    );
  });

  it("calls only the user's own address unreachable, and only without an old index", () => {
    const failed = (own: string | null, known: boolean) =>
      catalogReach({ mode: "auto", url: own }, { url: own, ok: false }, known);
    expect(failed(url, false)).toEqual({ searching: false, answer: "failed", unreachable: true });
    expect(failed(url, true).unreachable).toBe(false);
    expect(failed(null, false).unreachable).toBe(false);
  });

  it("neither searches nor misses an ignored catalog", () => {
    const ignored = catalogReach({ mode: "ignore", url }, { url, ok: false }, false);
    expect(ignored).toMatchObject({ searching: false, unreachable: false });
  });
});
