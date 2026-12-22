import { describe, expect, test } from "vitest";
import { profile, subject, timetable } from "./fixtures.test-util";
import {
  ACTIVE_KEY,
  CATALOG_KEY,
  CATALOG_MODE_KEY,
  CATALOG_URL_KEY,
  DATES_KEY,
  DEGREES_KEY,
  getBackupFile,
  IOS_HINT_KEY,
  loadActive,
  loadCatalogMode,
  loadCatalogUrl,
  loadBackup,
  loadCatalogCache,
  loadDates,
  loadNotes,
  loadOwnDegrees,
  loadOwnLocations,
  loadProfiles,
  loadSources,
  LOCATIONS_KEY,
  MAX_NOTES_LENGTH,
  NOTES_KEY,
  parseBackupFile,
  PROFILES_KEY,
  saveBackup,
  saveCatalogCache,
  saveActive,
  saveCatalogMode,
  saveCatalogUrl,
  saveDates,
  saveNotes,
  saveOwnDegrees,
  saveOwnLocations,
  saveProfiles,
  SOURCES_KEY,
  type KeyValueStore,
} from "./storage";
import { emptyCatalogCache } from "./catalog";

function memory(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

test("released: renaming a key loses what browsers hold", () => {
  expect({
    PROFILES_KEY,
    ACTIVE_KEY,
    DATES_KEY,
    LOCATIONS_KEY,
    DEGREES_KEY,
    CATALOG_KEY,
    SOURCES_KEY,
    CATALOG_MODE_KEY,
    CATALOG_URL_KEY,
    NOTES_KEY,
    IOS_HINT_KEY,
  }).toEqual({
    PROFILES_KEY: "tt.profiles.v1",
    ACTIVE_KEY: "tt.active.v1",
    DATES_KEY: "tt.dates.v1",
    LOCATIONS_KEY: "tt.locations.v1",
    DEGREES_KEY: "tt.degrees.v1",
    CATALOG_KEY: "tt.catalog.v1",
    SOURCES_KEY: "tt.sources.v1",
    CATALOG_MODE_KEY: "tt.catalogmode.v1",
    CATALOG_URL_KEY: "tt.catalogurl.v1",
    NOTES_KEY: "tt.notes.v1",
    IOS_HINT_KEY: "tt.ioshint.v1",
  });
});

test("released: the stored shape of a profile still loads and is still written", () => {
  const store = memory();
  const slot = {
    professor: "P",
    location: "WE.105",
    startTime: { hour: 8, minute: 0 },
    endTime: { hour: 9, minute: 30 },
  };
  const subjects = [
    {
      repeat: { type: "G1", day: "monday", ...slot },
      name: "ELK1",
      kind: ["Pr"],
      degreeProgram: "B-EI",
      group: { category: 10, index: 7 },
      onDemand: false,
      note: "n",
    },
    {
      repeat: { type: "I", dates: [{ date: "2026-10-05", ...slot }] },
      name: "M1",
      kind: ["SU", "Ue"],
      onDemand: true,
    },
  ];
  const stored = [
    {
      name: "P",
      locked: true,
      timetables: [
        {
          name: "BEI3",
          origin: { kind: "catalog", path: "semester/BEI3.json" },
          rejected: ["abcd1234"],
          subjects: { subjects, extra: [{ enabled: true }, { enabled: false }] },
        },
      ],
    },
  ];
  store.data.set("tt.profiles.v1", JSON.stringify(stored));
  const loaded = loadProfiles(store);
  expect(loaded[0].timetables[0].subjects).toHaveLength(2);
  saveProfiles(loaded, store);
  expect(JSON.parse(store.data.get("tt.profiles.v1")!)).toEqual(stored);
});

test("profiles round trip, Subjects included", () => {
  const store = memory();
  const t = timetable("T", [subject("A"), subject("B", { group: { category: 2, index: 1 } })], {
    origin: { kind: "catalog", path: "T.json" },
    rejected: ["h"],
  });
  t.subjects = t.subjects.with(0, { enabled: false });
  const saved = [profile("P", [t])];

  expect(saveProfiles(saved, store)).toBe(true);
  const [loaded] = loadProfiles(store);
  expect(loaded.timetables[0].subjects.toJSON()).toEqual(t.subjects.toJSON());
  expect(loaded.timetables[0].subjects.hash()).toBe(t.subjects.hash());
  expect(loaded).toMatchObject({ name: "P", timetables: [{ origin: t.origin, rejected: ["h"] }] });
});

test("a broken profile or duplicate name is dropped alone", () => {
  const store = memory();
  saveProfiles([profile("P", [timetable("T", [subject("A")])]), profile("P", [])], store);
  const stored = JSON.parse(store.data.get(PROFILES_KEY)!);
  stored.push({
    name: "Bad",
    timetables: [{ name: "T", subjects: { subjects: [], extra: [{}] } }],
  });
  stored.push({ name: "Q", timetables: [] });
  store.data.set(PROFILES_KEY, JSON.stringify(stored));

  expect(loadProfiles(store).map((p) => [p.name, p.timetables.length])).toEqual([
    ["P", 1],
    ["Q", 0],
  ]);
});

test("names differing only in case count as duplicates on load", () => {
  const store = memory();
  saveProfiles(
    [
      profile("Plan", [timetable("BEI3", []), timetable("bei3", [subject("A")])]),
      profile("PLAN", []),
    ],
    store,
  );
  expect(loadProfiles(store).map((p) => [p.name, p.timetables.map((t) => t.name)])).toEqual([
    ["Plan", ["BEI3"]],
  ]);
});

test("unreadable storage reads as empty", () => {
  const store = memory();
  store.data.set(PROFILES_KEY, "{not json");
  expect(loadProfiles(store)).toEqual([]);
  expect(loadProfiles(null)).toEqual([]);
  expect(loadDates(store)).toBeNull();
  expect(loadCatalogCache(store)).toEqual(emptyCatalogCache);
  const throwing: KeyValueStore = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("quota");
    },
  };
  expect(loadProfiles(throwing)).toEqual([]);
  expect(saveActive("P", throwing)).toBe(false);
  expect(loadCatalogMode(throwing)).toBe("auto");
});

test("active profile, catalog mode and URL", () => {
  const store = memory();
  expect(loadActive(store)).toBeNull();
  saveActive("P", store);
  expect(loadActive(store)).toBe("P");
  expect(loadCatalogMode(store)).toBe("auto");
  saveCatalogMode("ignore", store);
  expect(loadCatalogMode(store)).toBe("ignore");
  store.data.set("tt.catalogmode.v1", JSON.stringify("sometimes"));
  expect(loadCatalogMode(store)).toBe("auto");
  expect(loadCatalogUrl(store)).toBeNull();
  saveCatalogUrl("https://example.org/catalog/", store);
  expect(loadCatalogUrl(store)).toBe("https://example.org/catalog/");
  store.data.set("tt.catalogurl.v1", JSON.stringify("javascript:alert(1)"));
  expect(loadCatalogUrl(store)).toBeNull();
  saveCatalogUrl(null, store);
  expect(loadCatalogUrl(store)).toBeNull();
});

test("notes round trip, anything but a string reads as none", () => {
  const store = memory();
  expect(loadNotes(store)).toBe("");
  expect(saveNotes("Room 3.14\n\nBring the lab coat", store)).toBe(true);
  expect(loadNotes(store)).toBe("Room 3.14\n\nBring the lab coat");
  store.data.set("tt.notes.v1", "42");
  expect(loadNotes(store)).toBe("");
});

test("notes longer than the app lets the user type still load", () => {
  const store = memory();
  const long = "x".repeat(MAX_NOTES_LENGTH + 1);
  saveNotes(long, store);
  expect(loadNotes(store) === long).toBe(true);
});

test("saving null dates removes them", () => {
  const store = memory();
  saveDates(
    { year: 2025, lectureStart: "2025-10-01", lectureEnd: "2026-01-31", events: [] },
    store,
  );
  saveDates(null, store);
  expect(loadDates(store)).toBeNull();
});

test("own locations and degrees: saved, cleared, broken reads as none", () => {
  const store = memory();
  expect(loadOwnLocations(store)).toBeNull();
  expect(loadOwnDegrees(store)).toEqual([]);
  const locations = { locations: [{ code: "WE", name: "Wassertorstraße" }] };
  const degrees = [
    {
      name: "a",
      data: {
        subjects: [
          {
            code: "M1",
            name: { de: "Mathe 1", en: "Maths 1" },
            sws: { lecture: 2, exercise: 1, laboratory: 0 },
            lp: 5,
            description: { de: "d", en: "d" },
            test: { de: "t", en: "t" },
          },
        ],
      },
    },
    {
      name: "b",
      data: {
        subjects: [
          {
            code: "PH",
            name: { de: "Physik", en: "Physics" },
            sws: { lecture: 2, exercise: 1, laboratory: 0 },
            lp: 5,
            description: { de: "d", en: "d" },
            test: { de: "t", en: "t" },
          },
        ],
      },
    },
  ];
  expect(saveOwnLocations(locations, store)).toBe(true);
  expect(saveOwnDegrees(degrees, store)).toBe(true);
  expect(loadOwnLocations(store)).toEqual(locations);
  expect(loadOwnDegrees(store)).toEqual(degrees);
  saveOwnLocations(null, store);
  expect(loadOwnLocations(store)).toBeNull();
  store.data.set("tt.degrees.v1", JSON.stringify([degrees[0], degrees[0]]));
  expect(loadOwnDegrees(store)).toEqual([]);
  store.data.set("tt.degrees.v1", JSON.stringify([{ name: "a", data: { subjects: [{}] } }]));
  expect(loadOwnDegrees(store)).toEqual([]);
  for (const name of ["", "a/b", "CON", "a:b", "a."]) {
    store.data.set("tt.degrees.v1", JSON.stringify([{ ...degrees[0], name }]));
    expect(loadOwnDegrees(store)).toEqual([]);
  }
});

describe("backup", () => {
  const dates = { year: 2025, lectureStart: "2025-10-01", lectureEnd: "2026-01-31", events: [] };
  const locations = { locations: [{ code: "WE", name: "Wassertorstraße" }] };
  const degrees = [
    {
      name: "a",
      data: {
        subjects: [
          {
            code: "M1",
            name: { de: "Mathe 1", en: "Maths 1" },
            sws: { lecture: 2, exercise: 1, laboratory: 0 },
            lp: 5,
            description: { de: "d", en: "d" },
            test: { de: "t", en: "t" },
          },
        ],
      },
    },
  ];
  const url = "https://example.org/catalog/";

  function filled() {
    const store = memory();
    const t = timetable("T", [subject("A"), subject("B")], {
      origin: { kind: "catalog", path: "T.json" },
      rejected: ["h"],
    });
    t.subjects = t.subjects.with(1, { enabled: false });
    saveProfiles([{ ...profile("P", [t]), locked: true }, profile("Q", [])], store);
    saveActive("Q", store);
    saveDates(dates, store);
    saveOwnLocations(locations, store);
    saveOwnDegrees(degrees, store);
    saveCatalogMode("freeze", store);
    saveCatalogUrl(url, store);
    saveCatalogCache(emptyCatalogCache, store);
    saveNotes("Room\nmoved", store);
    return store;
  }

  test("round trips through JSON, locked, rejected and selection included", () => {
    const file = JSON.parse(JSON.stringify(getBackupFile(loadBackup(filled()))));
    const backup = parseBackupFile(file);
    expect(backup).not.toBeNull();
    const target = memory();
    expect(saveBackup(backup!, target)).toBe(true);
    const [p, q] = loadProfiles(target);
    expect(p).toMatchObject({ name: "P", locked: true, timetables: [{ rejected: ["h"] }] });
    expect(p.timetables[0].subjects.map((_, extra) => extra.enabled)).toEqual([true, false]);
    expect(q.name).toBe("Q");
    expect(loadActive(target)).toBe("Q");
    expect(loadDates(target)).toEqual(dates);
    expect(loadOwnLocations(target)).toEqual(locations);
    expect(loadOwnDegrees(target)).toEqual(degrees);
    expect(loadCatalogMode(target)).toBe("freeze");
    expect(loadCatalogUrl(target)).toBe(url);
    expect(loadNotes(target)).toBe("Room\nmoved");
    expect(loadSources(target)).toEqual(loadSources(filled()));
  });

  test("leaves the catalog cache and the iOS hint out, the cache untouched", () => {
    const file = getBackupFile(loadBackup(filled()));
    expect(Object.keys(file).sort()).toEqual(
      [
        "active",
        "catalogMode",
        "catalogUrl",
        "dates",
        "locations",
        "profiles",
        "sources",
        "degrees",
        "notes",
        "v",
      ].sort(),
    );
    const target = memory();
    target.setItem("tt.catalog.v1", "keep");
    saveBackup(parseBackupFile(file)!, target);
    expect(target.getItem("tt.catalog.v1")).toBe("keep");
  });

  test("restoring no dates clears the dates", () => {
    const target = filled();
    saveBackup({ ...loadBackup(target), dates: null }, target);
    expect(loadDates(target)).toBeNull();
  });

  test("an older backup restores own files, catalog mode, URL and notes as the defaults", () => {
    const target = filled();
    const {
      locations: _,
      degrees: __,
      catalogMode: ___,
      catalogUrl: ____,
      notes: _____,
      ...older
    } = JSON.parse(JSON.stringify(getBackupFile(loadBackup(filled()))));
    saveBackup(parseBackupFile(older)!, target);
    expect(loadOwnLocations(target)).toBeNull();
    expect(loadOwnDegrees(target)).toEqual([]);
    expect(loadCatalogMode(target)).toBe("auto");
    expect(loadCatalogUrl(target)).toBeNull();
    expect(loadNotes(target)).toBe("");
  });

  test("refuses a broken file whole, unlike the loaders: a restore replaces everything", () => {
    const good = JSON.parse(JSON.stringify(getBackupFile(loadBackup(filled()))));
    expect(parseBackupFile(null)).toBeNull();
    expect(parseBackupFile([])).toBeNull();
    expect(parseBackupFile({ ...good, v: 2 })).toBeNull();
    const oneBroken = [...good.profiles, { name: "" }];
    expect(parseBackupFile({ ...good, profiles: oneBroken })).toBeNull();
    expect(parseBackupFile({ ...good, profiles: [good.profiles[0], good.profiles[0]] })).toBeNull();
    const [p] = good.profiles;
    const twice = { ...p, timetables: [p.timetables[0], p.timetables[0]] };
    expect(parseBackupFile({ ...good, profiles: [twice] })).toBeNull();
    const lower = { ...p, name: p.name.toLowerCase() };
    expect(parseBackupFile({ ...good, profiles: [p, lower] })).toBeNull();
    const cased = { ...p.timetables[0], name: p.timetables[0].name.toLowerCase() };
    const casedTwice = { ...p, timetables: [p.timetables[0], cased] };
    expect(parseBackupFile({ ...good, profiles: [casedTwice] })).toBeNull();
    expect(parseBackupFile({ ...good, dates: { year: "x" } })).toBeNull();
    expect(parseBackupFile({ ...good, locations: { locations: [{ code: "" }] } })).toBeNull();
    expect(parseBackupFile({ ...good, notes: 1 })).toBeNull();
  });
});
