import { afterEach, expect, test, vi } from "vitest";
import {
  catalogDatesNews,
  catalogFetcher,
  catalogNews,
  frozenIndex,
  readableFiles,
  isOwnCatalog,
} from "@/lib/catalog";
import {
  Catalog,
  emptyCatalogCache,
  refreshCache,
  type CatalogIndex,
  type CatalogSources,
} from "@/lib/primitives/catalog";
import { fakeCatalog, subject } from "@/lib/primitives/fixtures.test-util";
import { overridesOf } from "@/lib/primitives/overrides";

const degree = { subjects: [] };
const locations = { locations: [] };
const none = { locations: null, degrees: [] };

afterEach(() => {
  vi.unstubAllGlobals();
});

test("the built-in catalog lies next to the app, also for a page opened on a share link's /s/", async () => {
  const asked: string[] = [];
  vi.stubGlobal("window", {
    location: { origin: "https://example.org", href: "https://example.org/s/#v=1" },
  });
  vi.stubGlobal("fetch", async (url: string | URL) => {
    asked.push(String(url));
    return Response.json({});
  });
  await catalogFetcher(null)("index.json");
  expect(asked).toEqual(["https://example.org/catalog/index.json"]);
});

test("a changed catalog degree file is news unless an own file replaces it", async () => {
  const { catalog } = fakeCatalog({ "degrees/B-A.degree": degree, "degrees/B-B.degree": degree });
  const withOldA = {
    ...emptyCatalogCache,
    files: { "degrees/B-A.degree": { hash: "old", data: degree } },
  };
  const { cache: after } = await refreshCache(withOldA, catalog);
  expect(catalogNews(withOldA, after, none).degrees).toBe(true);
  for (const name of ["B-A", "b-a"]) {
    const own = { locations: null, degrees: [{ name, data: degree }] };
    expect(catalogNews(withOldA, after, own).degrees).toBe(false);
  }
});

test("a first download and an unchanged file are no news", async () => {
  const { catalog } = fakeCatalog({ "degrees/B-A.degree": degree });
  const { cache: after } = await refreshCache(emptyCatalogCache, catalog);
  expect(after.files["degrees/B-A.degree"]).toBeDefined();
  expect(catalogNews(emptyCatalogCache, after, none).degrees).toBe(false);
  expect(catalogNews(after, after, none).degrees).toBe(false);
});

test("a changed locations file is news unless own locations replace it", async () => {
  const { catalog } = fakeCatalog({ "locations.json": locations });
  const before = {
    ...emptyCatalogCache,
    files: { "locations.json": { hash: "old", data: locations } },
  };
  const { cache: after } = await refreshCache(before, catalog);
  expect(catalogNews(before, after, none)).toEqual({ locations: true, degrees: false });
  expect(catalogNews(before, after, { ...none, locations }).locations).toBe(false);
});

test("a failed download keeps the old copy: no news", async () => {
  const { catalog } = fakeCatalog({ "degrees/B-A.degree": undefined });
  const before = {
    ...emptyCatalogCache,
    files: { "degrees/B-A.degree": { hash: "old", data: degree } },
  };
  const { cache: after } = await refreshCache(before, catalog);
  expect(after.files["degrees/B-A.degree"].hash).toBe("old");
  expect(catalogNews(before, after, none).degrees).toBe(false);
});

test("a file that does not match its schema is a failed download: the old copy stays, no news", async () => {
  const { catalog, fetched } = fakeCatalog({
    "locations.json": { locations: [{ code: "WE", mapsUrl: "maps.example/a" }] },
    "degrees/B-A.degree": { subjects: [{ code: "M1" }] },
    "timetables/A.json": "not checked here",
  });
  const files = {
    "locations.json": { hash: "old", data: { locations: [{ code: "WE" }] } },
    "degrees/B-A.degree": { hash: "old", data: degree },
  };
  const read = readableFiles(catalog.index!, (path) => catalog.json(path));
  const before = { ...emptyCatalogCache, files };
  const { cache: after } = await refreshCache(before, new Catalog(catalog.index, read));
  expect(after.files).toEqual(files);
  expect(catalogNews(before, after, none)).toEqual({ locations: false, degrees: false });
  expect(fetched.sort()).toEqual(["degrees/B-A.degree", "locations.json"]);
  expect(await read("timetables/A.json")).toBe("not checked here");
});

test("a dropped cache is no news", async () => {
  const { catalog } = fakeCatalog({ "locations.json": locations, "degrees/B-A.degree": degree });
  const { cache: full } = await refreshCache(emptyCatalogCache, catalog);
  expect(catalogNews(full, emptyCatalogCache, none)).toEqual({ locations: false, degrees: false });
});

const at = (hash: string | null, datesManual = false): CatalogSources => ({
  dates: hash === null ? null : { path: "dates.json", hash },
  datesManual,
});

const offers = (hash: string): CatalogIndex => ({
  version: 1,
  files: [{ path: "dates.json", kind: "dates", hash }],
});

test("new catalog dates are news only when catalog dates were replaced", () => {
  expect(catalogDatesNews(at("a"), at("b"), offers("b"))).toBe(true);
  expect(catalogDatesNews(at("a"), at("a"), offers("b"))).toBe(false);
});

test("catalog dates a restored backup brought are no news: the catalog does not list them", () => {
  expect(catalogDatesNews(at("a"), at("b"), offers("a"))).toBe(false);
  expect(catalogDatesNews(at("a"), at("b"), null)).toBe(false);
});

test("a first install and a removal of catalog dates are no news", () => {
  expect(catalogDatesNews(at(null), at("b"), offers("b"))).toBe(false);
  expect(catalogDatesNews(at("a"), at(null), offers("b"))).toBe(false);
});

test("the user's own switch from or to their own dates is no news", () => {
  expect(catalogDatesNews(at("a", true), at("b"), offers("b"))).toBe(false);
  expect(catalogDatesNews(at("a"), at("b", true), offers("b"))).toBe(false);
});

test("frozen, locations and degrees the catalog dropped or renamed stay in use", async () => {
  const at = (code: string) => ({ locations: [{ code }] });
  const old = fakeCatalog({
    "degrees/B-A.degree": degree,
    "locations.json": at("WE"),
    "timetables/gone.json": [subject("M1")],
  });
  const { cache: before } = await refreshCache(emptyCatalogCache, old.catalog, false);
  const { catalog } = fakeCatalog({
    "places.json": at("KA"),
    "timetables/new.json": [subject("M2")],
  });
  const index = frozenIndex(before, catalog.index!);
  expect(new Catalog(index).timetables.map((entry) => entry.path)).toEqual(["timetables/new.json"]);
  const frozen = new Catalog(index, (path) => catalog.json(path));
  const { cache: after } = await refreshCache(before, frozen, false);
  const { locations: buildings, degrees } = overridesOf(frozen, after, none);
  expect(Object.keys(buildings)).toEqual(["WE"]);
  expect(Object.keys(degrees)).toEqual(["B-A"]);
  expect(frozenIndex(after, catalog.index!).files).toEqual(index.files);
  const { cache: auto } = await refreshCache(after, catalog);
  expect(Object.keys(auto.files)).toEqual(["places.json"]);
  expect(frozenIndex(emptyCatalogCache, catalog.index!)).toBe(catalog.index);
});

test("an address that is the default one, typed out, is no catalog of one's own", () => {
  vi.stubGlobal("window", { location: { origin: "https://example.org" } });
  expect(isOwnCatalog(null)).toBe(false);
  expect(isOwnCatalog("https://example.org/catalog/")).toBe(false);
  expect(isOwnCatalog("https://example.org/catalog")).toBe(false);
  expect(isOwnCatalog("https://other.example/catalog/")).toBe(true);
});
