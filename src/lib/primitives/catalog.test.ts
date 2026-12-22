import { afterEach, describe, expect, test, vi } from "vitest";
import {
  Catalog,
  CatalogKind,
  datesToInstall,
  degreeProgramOf,
  emptyCatalogCache,
  emptySources,
  httpFetcher,
  isEntryContent,
  parseCatalogIndex,
  parseDates,
  parseDegree,
  parseLocations,
  refreshCache,
  timetableNameOf,
} from "./catalog";
import { fakeCatalog, subject } from "./fixtures.test-util";
import { shortHash, subjectsHash } from "./subject";

const bei3 = [subject("ELK1"), subject("M1")];

describe("Catalog", () => {
  test("load reads the index, a missing or unknown-version index lists nothing", async () => {
    const { catalog } = fakeCatalog({ "timetables/BEI3.json": bei3 });
    const loaded = await Catalog.load((path) => catalog.json(path === "index.json" ? "x" : path));
    expect(loaded.index).toBeNull();
    expect((await Catalog.load(async () => ({ version: 2, files: [] }))).index).toBeNull();
    const v1 = await Catalog.load(async () => catalog.index);
    expect(v1.timetables).toHaveLength(1);
  });

  test("names a timetable after its file, origin relative to timetables/", () => {
    const { catalog } = fakeCatalog({ "timetables/semester/BEI3.json": bei3 });
    const [entry] = catalog.timetables;
    expect(timetableNameOf(entry)).toBe("BEI3");
    expect(catalog.entryOf({ kind: "catalog", path: "semester/BEI3.json" })).toBe(entry);
    expect(catalog.entryOf({ kind: "local" })).toBeNull();
  });

  test("sources match by hash without downloading, load verifies the content", async () => {
    const hash = subjectsHash(bei3);
    const { catalog, fetched } = fakeCatalog(
      { "timetables/BEI3.json": bei3, "timetables/Stale.json": [subject("X")] },
      { "timetables/Stale.json": hash },
    );
    const sources = catalog.sources(hash);
    expect(sources.map((s) => s.name)).toEqual(["BEI3", "Stale"]);
    expect(fetched).toEqual([]);
    expect(await sources[0].load()).toEqual(bei3);
    expect(await sources[1].load()).toBeNull();
  });

  test("a timetable outside timetables/ has no origin path and is left out", () => {
    const entry = (path: string) => ({ path, kind: CatalogKind.Timetables, hash: "h" });
    const files = [entry("BEI3.json"), entry("timetables/"), entry("timetables/BEI3.json")];
    expect(new Catalog({ version: 1, files }).timetables).toEqual([files[2]]);
  });

  test("subjects refuses a file that is not the version the index lists", async () => {
    const { catalog } = fakeCatalog(
      { "timetables/BEI3.json": bei3 },
      { "timetables/BEI3.json": subjectsHash([subject("M1")]) },
    );
    expect(await catalog.subjects(catalog.timetables[0])).toBeNull();
  });

  test("subjects rejects broken files", async () => {
    const { catalog } = fakeCatalog({
      "timetables/Broken.json": [{ name: "no kind" }],
      "timetables/Old.json": { name: "Old", semester: {}, subjects: bei3 },
    });
    const [broken, notAPlainArray] = catalog.timetables;
    expect(await catalog.subjects(broken)).toBeNull();
    expect(await catalog.subjects(notAPlainArray)).toBeNull();
  });
});

describe("refreshCache", () => {
  test("downloads small files only, reports changes, drops unlisted paths", async () => {
    const { catalog, fetched } = fakeCatalog({
      "locations.json": { locations: [] },
      "degrees/bei.degree": { subjects: [] },
      "timetables/BEI3.json": bei3,
    });
    const first = await refreshCache(
      { ...emptyCatalogCache, files: { "gone.json": { hash: "x", data: 1 } } },
      catalog,
    );
    expect(Object.keys(first.cache.files).sort()).toEqual(["degrees/bei.degree", "locations.json"]);
    expect(fetched).not.toContain("timetables/BEI3.json");
    expect(first.updated.size).toBe(0);

    const stale = {
      ...first.cache,
      files: { ...first.cache.files, "locations.json": { hash: "old", data: {} } },
    };
    expect([...(await refreshCache(stale, catalog)).updated]).toEqual(["locations"]);
  });

  test("with auto-update off a stale copy stays, only a missing one is downloaded", async () => {
    const { catalog, fetched } = fakeCatalog({
      "locations.json": { locations: [] },
      "degrees/bei.degree": { subjects: [] },
    });
    const stale = { index: null, files: { "locations.json": { hash: "old", data: {} } } };
    const kept = await refreshCache(stale, catalog, false);
    expect(kept.cache.files["locations.json"].hash).toBe("old");
    expect(fetched).toEqual(["degrees/bei.degree"]);
  });

  test("a failed download keeps the copy the device has", async () => {
    const { catalog } = fakeCatalog({ "locations.json": { locations: [] } });
    const offline = new Catalog(catalog.index, async () => undefined);
    const files = { "locations.json": { hash: "old", data: {} } };
    const { cache, updated } = await refreshCache({ index: null, files }, offline);
    expect(cache.files).toEqual(files);
    expect(updated.size).toBe(0);
  });

  test("keeps a copy that is not what the index lists, but asks again next time", async () => {
    const locations = { locations: [{ code: "WE" }] };
    const { catalog, fetched } = fakeCatalog(
      { "locations.json": locations },
      { "locations.json": shortHash({ locations: [] }) },
    );
    const first = await refreshCache(emptyCatalogCache, catalog);
    expect(first.cache.files["locations.json"]).toEqual({
      hash: shortHash(locations),
      data: locations,
    });
    expect(isEntryContent(catalog.entries(CatalogKind.Locations)[0], locations)).toBe(false);
    await refreshCache(first.cache, catalog);
    expect(fetched).toEqual(["locations.json", "locations.json"]);
    const fixed = fakeCatalog(
      { "locations.json": locations },
      { "locations.json": shortHash(locations) },
    );
    const current = await refreshCache(first.cache, fixed.catalog);
    expect(current.updated.size).toBe(0);
    expect(fixed.fetched).toEqual([]);
  });

  test("downloads the small files at once", async () => {
    let running = 0;
    let most = 0;
    const files: Record<string, unknown> = {
      "locations.json": { locations: [] },
      "degrees/a.degree": { subjects: [] },
      "degrees/b.degree": { subjects: [] },
    };
    const catalog = new Catalog(
      {
        version: 1,
        files: Object.keys(files).map((path) => ({
          path,
          kind: path.startsWith("degrees/") ? CatalogKind.Degrees : CatalogKind.Locations,
          hash: shortHash(files[path]),
        })),
      },
      async (path) => {
        most = Math.max(most, ++running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running--;
        return files[path];
      },
    );
    const { cache } = await refreshCache(emptyCatalogCache, catalog);
    expect(Object.keys(cache.files)).toEqual(Object.keys(files));
    expect(most).toBe(3);
  });
});

describe("parseCatalogIndex", () => {
  test("leaves out an entry it cannot read, not the whole index", () => {
    const index = parseCatalogIndex({
      version: 1,
      files: [
        { path: "locations.json", kind: "locations", hash: "a" },
        { path: "rooms.json", kind: "rooms", hash: "b" },
        { path: "dates.json", kind: "dates", hash: "c", modified: "26.10.2026" },
      ],
    });
    expect(index?.files.map((entry) => entry.path)).toEqual(["locations.json"]);
    expect(parseCatalogIndex({ version: 2, files: [] })).toBeNull();
    expect(parseCatalogIndex(undefined)).toBeNull();
  });
});

const info = (code: string, de: string, en: string) => ({
  code,
  name: { de, en },
  sws: { lecture: 2, exercise: 1, laboratory: 0 },
  lp: 5,
  description: { de: "d", en: "d" },
  test: { de: "t", en: "t" },
});

test("parseDegree: one file, codes upper case, broken is null", () => {
  expect(parseDegree({ subjects: [info("m1", "Mathe", "Maths")] })).toEqual({
    M1: info("m1", "Mathe", "Maths"),
  });
  expect(parseDegree("broken")).toBeNull();
});

test("degreeProgramOf: file name in the flat degrees/ without .degree", () => {
  const of = (path: string) => degreeProgramOf({ path, kind: CatalogKind.Degrees, hash: "h" });
  expect(of("degrees/B-EI.degree")).toBe("B-EI");
  expect(of("degrees/ee/B-EI.degree")).toBeNull();
  expect(of("degrees/B-EI.json")).toBeNull();
  expect(of("degrees/.degree")).toBeNull();
  expect(of("other/B-EI.degree")).toBeNull();
});

test("datesToInstall", () => {
  const { catalog } = fakeCatalog({ "dates.json": {} });
  const installed = { path: "dates.json", hash: "h-dates.json" };
  expect(datesToInstall(emptySources, catalog)?.path).toBe("dates.json");
  expect(datesToInstall({ dates: installed, datesManual: false }, catalog)).toBeNull();
  expect(datesToInstall({ dates: null, datesManual: true }, catalog)).toBeNull();
  const old = { dates: { path: "dates.json", hash: "old" }, datesManual: false };
  expect(datesToInstall(old, catalog)?.path).toBe("dates.json");
  expect(datesToInstall(old, catalog, false)).toBeNull();
  expect(datesToInstall(emptySources, Catalog.empty)).toBeNull();
});

test("parseDates refuses a lecture period that ends before it starts", () => {
  const dates = { year: 2026, lectureStart: "2026-10-05", lectureEnd: "2027-01-29", events: [] };
  expect(parseDates(dates)).toEqual(dates);
  expect(parseDates({ ...dates, lectureEnd: "2026-10-05" })).not.toBeNull();
  expect(parseDates({ ...dates, lectureEnd: "2026-10-04" })).toBeNull();
});

test("a location's links are web links only: they are rendered as href, from any catalog", () => {
  const links = (url: string) =>
    parseLocations({ locations: [{ code: "WE", mapsUrl: url, siteUrl: url }] }).WE?.mapsUrl;
  expect(links("https://example.org/we")).toBe("https://example.org/we");
  for (const url of ["javascript:alert(1)", "data:text/html,x", "file:///etc", "geo:49,11"]) {
    expect(links(url)).toBeUndefined();
  }
});

describe("httpFetcher", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("a request that takes too long reads as missing", async () => {
    const stalledUntilAborted = (_url: URL, init: RequestInit) =>
      new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    vi.stubGlobal("fetch", stalledUntilAborted);
    expect(await httpFetcher("https://example.org/catalog", 10)("index.json")).toBeUndefined();
  });

  test("reads a file relative to the base URL", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: URL) => {
      asked.push(url.href);
      return new Response(JSON.stringify({ version: 1 }));
    });
    expect(await httpFetcher("https://example.org/catalog")("index.json")).toEqual({ version: 1 });
    expect(asked).toEqual(["https://example.org/catalog/index.json"]);
  });

  test("finds catalog/ next to the page by default", async () => {
    const asked: string[] = [];
    vi.stubGlobal("location", { href: "https://example.org/app/index.html" });
    vi.stubGlobal("fetch", async (url: URL) => {
      asked.push(url.href);
      return new Response("[]");
    });
    await httpFetcher()("index.json");
    expect(asked).toEqual(["https://example.org/app/catalog/index.json"]);
  });

  test("revalidates instead of taking a stale copy from the browser's HTTP cache", async () => {
    const caches: (RequestCache | undefined)[] = [];
    vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
      caches.push(init.cache);
      return new Response("[]");
    });
    await httpFetcher("https://example.org/catalog/")("index.json");
    expect(caches).toEqual(["no-cache"]);
  });

  test("asks for a path with # or % in a name as it is", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: URL) => {
      asked.push(url.href);
      return new Response("[]");
    });
    const fetchJson = httpFetcher("https://example.org/catalog/");
    await fetchJson("timetables/C#-Kurs.json");
    await fetchJson("timetables/100% Plan.json");
    expect(asked).toEqual([
      "https://example.org/catalog/timetables/C%23-Kurs.json",
      "https://example.org/catalog/timetables/100%25%20Plan.json",
    ]);
  });
});
