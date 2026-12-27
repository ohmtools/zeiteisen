import { createEffect, createRoot, flush } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Catalog, Sources } from "~/lib/model/catalog";
import { hashOfRaw } from "~/lib/model/hash";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { lessonsIn } from "~/lib/model/testing";
import {
  CATALOG,
  CATALOG_MODE,
  CATALOG_URL,
  DATES,
  SOURCES,
} from "~/lib/storage";

import {
  byAnotherTab,
  closeTabs,
  createServer,
  indexFor,
  openTab,
  refuse,
  settled,
  storedIn,
  type Tab,
} from "./catalog.testing";
import type { News } from "./catalog";
import { isRefusing } from "./stored";

const semester = (lectureEnd: string): Semester => ({
  year: 2026,
  lectureStart: "2026-10-05",
  lectureEnd,
  events: [],
});
const [FIRST, NEWER, OWN] = ["2027-01-22", "2027-01-29", "2027-02-05"].map(
  semester,
);
const places = (name: string) => ({ locations: [{ code: "KA", name }] });
const text = { de: "Text", en: "Text" };
const program = (lp: number) => ({
  subjects: [
    {
      code: "MA3",
      lp,
      name: { de: "Mathematik 3", en: "Mathematics 3" },
      sws: { lecture: 4, exercise: 2, laboratory: 0 },
      description: text,
      test: text,
    },
  ],
});
const lesson = (name: string) => ({
  name,
  kind: ["SU"],
  onDemand: false,
  repeat: {
    type: "A",
    day: "monday",
    startTime: { hour: 8, minute: 0 },
    endTime: { hour: 9, minute: 30 },
  },
});

const FILES = {
  "dates.json": FIRST,
  "locations.json": places("Keßlerplatz"),
  "degrees/B-EI.degree": program(5),
  "timetables/EI/BEI3.timetable": [lesson("MA3"), lesson("PHY")],
};
const NEWER_FILES = {
  ...FILES,
  "dates.json": NEWER,
  "locations.json": places("Keßlerplatz (neu)"),
  "degrees/B-EI.degree": program(8),
  "timetables/EI/BEI3.timetable": [lesson("MA3")],
};
const OTHER = "https://catalog.example.org/catalog/";
const NOTHING: Catalog = { index: null, files: {} };
const NO_DATES: Sources = { dates: null, datesManual: false };

const noteOf = (dates: Semester, datesManual = false): Sources => ({
  dates: { path: "dates.json", hash: hashOfRaw(dates) },
  datesManual,
});
const stored = () => ({
  dates: storedIn(DATES),
  sources: storedIn(SOURCES),
  locations: storedIn(CATALOG).files["locations.json"]?.data,
});
const FROM_FIRST = {
  dates: FIRST,
  sources: noteOf(FIRST),
  locations: FILES["locations.json"],
};
const FROM_NEWER = {
  dates: NEWER,
  sources: noteOf(NEWER),
  locations: NEWER_FILES["locations.json"],
};

const comes = (event: string, target: EventTarget = window) => {
  target.dispatchEvent(new Event(event));
  flush();
};
const readAgain = async () => {
  comes("online");
  await settled();
};

/** What a tab says, in order */
function heard({ catalog }: Tab) {
  const all: News[] = [];
  createRoot(() =>
    createEffect(catalog.news, (news) => void (news && all.push(news))),
  );
  flush();
  return all;
}

let server: ReturnType<typeof createServer>;
beforeEach(() => {
  localStorage.clear();
  server = createServer(FILES);
});
afterEach(closeTabs);

/** The first visit is over, and the catalog has something newer. */
async function visited(...timetables: Timetable[]) {
  const tab = openTab(timetables);
  await settled();
  expect(stored()).toEqual(FROM_FIRST);
  server.serve(NEWER_FILES);
  server.asked.length = 0;
  return tab;
}

describe("a reading", () => {
  it("brings everything at the first visit, without a word", async () => {
    const tab = openTab();
    const news = heard(tab);
    expect(tab.catalog.isSearching()).toBe(true);
    await settled();
    expect(stored()).toEqual(FROM_FIRST);
    expect(tab.dates.value()).toEqual(FIRST);
    expect(tab.catalog.isSearching()).toBe(false);
    expect(tab.catalog.locations()).toEqual([
      { code: "KA", name: "Keßlerplatz" },
    ]);
    expect(tab.catalog.degreePrograms()).toMatchObject([
      { name: "B-EI", modules: [{ code: "MA3" }] },
    ]);
    expect(news).toEqual([]);
  });

  it("brings what is newer and says so once", async () => {
    const news = heard(await visited());
    await readAgain();
    await readAgain();
    expect(stored()).toEqual(FROM_NEWER);
    expect(news).toEqual([
      { dates: true, locations: true, degreePrograms: true },
    ]);
  });

  it("asks only for the index and writes nothing where nothing is newer", async () => {
    await visited();
    server.serve(FILES);
    const write = vi.spyOn(Storage.prototype, "setItem");
    await readAgain();
    expect(server.asked).toEqual(["index.json"]);
    expect(write).not.toHaveBeenCalled();
  });

  it("offers the timetables before the small files are there", async () => {
    server.hold("locations.json");
    const { catalog } = openTab();
    await settled();
    expect(catalog.index()?.files).toHaveLength(4);
    expect(catalog.isSearching()).toBe(false);
    expect(stored().dates).toBeNull();
    await server.letGo();
    expect(stored()).toEqual(FROM_FIRST);
  });

  it("may bring what the index before did not have: it is searched again until then", async () => {
    const { catalog } = await visited();
    server.hold("index.json");
    catalog.ask();
    await settled();
    expect(catalog.isSearching()).toBe(true);
    await server.letGo();
    expect(catalog.isSearching()).toBe(false);
  });

  it("without an answer changes nothing and says nothing", async () => {
    const tab = await visited();
    const news = heard(tab);
    server.fail();
    await readAgain();
    expect(stored()).toEqual(FROM_FIRST);
    expect(tab.catalog.index()?.files).toHaveLength(4);
    expect(tab.catalog.isUnreachable()).toBe(false);
    expect(news).toEqual([]);
  });

  it("brings the dates again where only their note is left", async () => {
    localStorage.setItem(SOURCES.key, SOURCES.write(noteOf(FIRST)));
    localStorage.setItem(DATES.key, '{"year":"?"}');
    openTab();
    await settled();
    expect(stored()).toEqual(FROM_FIRST);
  });

  it("of a frozen catalog brings the dates again once the person has deleted them, also if it has newer ones", async () => {
    const { catalog } = await visited();
    catalog.change({ mode: "freeze" });
    await settled();
    expect(stored()).toEqual(FROM_FIRST);
    byAnotherTab(DATES, null)();
    byAnotherTab(SOURCES, NO_DATES)();
    await readAgain();
    expect([FIRST, NEWER]).toContainEqual(stored().dates);
  });

  it("brings the other files, however deep one of them is nested", async () => {
    const deep = "[".repeat(50_000) + "]".repeat(50_000);
    const fetching = vi.mocked(globalThis.fetch);
    const answer = fetching.getMockImplementation()!;
    fetching.mockImplementation(async (input, init) =>
      String(input).endsWith("dates.json")
        ? new Response(deep)
        : answer(input, init),
    );
    openTab();
    await settled();
    expect(stored().locations).toEqual(FILES["locations.json"]);
  });

  it("leaves dates that are not what the index announces", async () => {
    await visited();
    server.serve(
      { ...NEWER_FILES, "dates.json": OWN },
      undefined,
      indexFor(NEWER_FILES),
    );
    await readAgain();
    expect(stored()).toEqual({ ...FROM_NEWER, ...only(FROM_FIRST) });
  });
});

/** The first two answers for this file are the ones from before. */
function keepsOld(path: keyof typeof FILES) {
  const fetching = vi.mocked(globalThis.fetch);
  const answer = fetching.getMockImplementation()!;
  let answers = 0;
  fetching.mockImplementation(async (input, init) => {
    const isOld = String(input).endsWith(path) && answers++ < 2;
    return isOld
      ? ({ ok: true, json: async () => FILES[path] } as Response)
      : answer(input, init);
  });
}

const only = ({ dates, sources }: typeof FROM_FIRST) => ({ dates, sources });

describe("nothing asks while the catalog is ignored", () => {
  beforeEach(() => {
    localStorage.setItem(CATALOG_MODE.key, '"ignore"');
    localStorage.setItem(
      CATALOG.key,
      CATALOG.write({
        index: { version: 1, files: [] },
        files: { "locations.json": { hash: "a", data: places("Alt") } },
      }),
    );
  });

  it("whatever happens, and what lies there is not used", async () => {
    const { catalog } = openTab();
    comes("online");
    catalog.ask();
    await settled();
    expect(server.asked).toEqual([]);
    expect(catalog.index()).toBeNull();
    expect(catalog.locations()).toEqual([]);
    expect(catalog.isSearching()).toBe(false);
    expect(await catalog.takeDates()).toBe("dropped");
    expect(await catalog.lessonsOf(indexFor(FILES).files[3] as never)).toBe(
      undefined,
    );
    expect(server.asked).toEqual([]);
  });
});

describe.each(["index.json", "locations.json"])(
  "while %s is under way",
  (path) => {
    const DROPPED = { dates: null, sources: NO_DATES, locations: undefined };

    async function underWay() {
      const tab = await visited();
      server.hold(path);
      comes("online");
      await settled();
      expect(server.asked).toContain(path);
      return tab;
    }

    it("the catalog is ignored: the answer brings nothing back", async () => {
      const { catalog, dates } = await underWay();
      catalog.change({ mode: "ignore" });
      await settled();
      await server.letGo();
      expect(stored()).toEqual(DROPPED);
      expect(storedIn(CATALOG)).toEqual(NOTHING);
      expect(dates.value()).toBeNull();
    });

    it.each([
      ["its event has come", true],
      ["its event is still to come", false],
    ])("another tab ignores it, %s: the same", async (_, isHeard) => {
      await underWay();
      const events = [
        byAnotherTab(CATALOG, NOTHING),
        byAnotherTab(DATES, null),
        byAnotherTab(SOURCES, NO_DATES),
        byAnotherTab(CATALOG_MODE, "ignore"),
      ];
      if (isHeard) for (const event of events) event();
      await server.letGo();
      expect(stored()).toEqual(DROPPED);
      expect(storedIn(CATALOG)).toEqual(NOTHING);
    });

    it("another address is set: only the new catalog's files come", async () => {
      const { catalog } = await underWay();
      server.serve({ "locations.json": places("Woanders") }, OTHER);
      catalog.change({ url: OTHER });
      await server.letGo();
      expect(stored()).toEqual({ ...DROPPED, locations: places("Woanders") });
      expect(Object.keys(storedIn(CATALOG).files)).toEqual(["locations.json"]);
    });

    it("another tab sets another address, its event still to come: the same", async () => {
      await underWay();
      byAnotherTab(CATALOG, NOTHING);
      byAnotherTab(DATES, null);
      byAnotherTab(SOURCES, NO_DATES);
      server.serve({ "locations.json": places("Woanders") }, OTHER);
      const event = byAnotherTab(CATALOG_URL, OTHER);
      await server.letGo();
      event();
      await settled();
      expect(stored()).toEqual({ ...DROPPED, locations: places("Woanders") });
    });

    it("another tab freezes it, its event still to come: what is there stays", async () => {
      await underWay();
      const event = byAnotherTab(CATALOG_MODE, "freeze");
      await server.letGo();
      expect(stored()).toEqual(FROM_FIRST);
      event();
      await settled();
      expect(stored()).toEqual(FROM_FIRST);
    });

    it("the user loads own dates: they stay, the other files come", async () => {
      const { catalog, dates } = await underWay();
      expect(catalog.setOwnDates(OWN)).toBe(true);
      await server.letGo();
      expect(stored()).toEqual({
        ...FROM_NEWER,
        dates: OWN,
        sources: noteOf(FIRST, true),
      });
      expect(dates.value()).toEqual(OWN);
    });

    it("the user loads own dates that cannot be stored: they stay, too", async () => {
      const { catalog, dates } = await underWay();
      refuse(DATES.key, SOURCES.key);
      expect(catalog.setOwnDates(OWN)).toBe(false);
      await server.letGo();
      expect(dates.value()).toEqual(OWN);
      expect(stored()).toEqual({ ...FROM_NEWER, ...only(FROM_FIRST) });
    });

    it("another tab loads own dates, its event still to come: they stay", async () => {
      const { dates } = await underWay();
      byAnotherTab(DATES, OWN);
      byAnotherTab(SOURCES, noteOf(FIRST, true));
      await server.letGo();
      expect(stored()).toMatchObject({
        dates: OWN,
        sources: noteOf(FIRST, true),
      });
      expect(dates.value()).toEqual(OWN);
    });

    it("another tab has read something later: it stays", async () => {
      await underWay();
      const latest = { "locations.json": places("Ganz neu") };
      byAnotherTab(CATALOG, {
        index: indexFor(latest) as Catalog["index"],
        files: {
          "locations.json": {
            hash: hashOfRaw(latest["locations.json"]),
            data: latest["locations.json"],
          },
        },
      });
      await server.letGo();
      expect(stored()).toEqual({
        ...FROM_FIRST,
        locations: latest["locations.json"],
      });
    });
  },
);

describe("a change of the setting", () => {
  it("drops what the old catalog brought before the new setting is stored", async () => {
    const { catalog } = await visited();
    const forget = vi.spyOn(caches, "delete");
    const write = vi.spyOn(Storage.prototype, "setItem");
    expect(catalog.change({ mode: "ignore" })).toEqual({
      isStored: true,
      hasRemovedDates: true,
    });
    const keys = write.mock.calls.map(([key]) => key);
    expect(keys.at(-1)).toBe(CATALOG_MODE.key);
    expect(keys.toSorted()).toEqual(
      [CATALOG.key, DATES.key, SOURCES.key, CATALOG_MODE.key].toSorted(),
    );
    expect(forget).toHaveBeenCalledWith("catalog");
    expect(localStorage.getItem(CATALOG.key)).toBe('{"index":null,"files":{}}');
  });

  it("to another address drops them, too, without a word: others are about to come", async () => {
    const tab = await visited();
    const news = heard(tab);
    server.serve(NEWER_FILES, OTHER);
    expect(tab.catalog.change({ url: OTHER })).toEqual({
      isStored: true,
      hasRemovedDates: false,
    });
    expect(stored().dates).toBeNull();
    await settled();
    expect(stored()).toEqual(FROM_NEWER);
    expect(news).toEqual([]);
  });

  it("between keeping up to date and freezing drops nothing and reads at once", async () => {
    const { catalog } = await visited();
    const forget = vi.spyOn(caches, "delete");
    catalog.change({ mode: "freeze" });
    await settled();
    expect(stored()).toEqual(FROM_FIRST);
    expect(server.asked).toEqual(["index.json"]);
    catalog.change({ mode: "auto" });
    await settled();
    expect(stored()).toEqual(FROM_NEWER);
    expect(forget).not.toHaveBeenCalled();
  });

  it("to the same does nothing", async () => {
    const { catalog } = await visited();
    const write = vi.spyOn(Storage.prototype, "setItem");
    expect(catalog.change({ mode: "auto", url: null })).toEqual({
      isStored: true,
      hasRemovedDates: false,
    });
    await settled();
    expect(write).not.toHaveBeenCalled();
    expect(server.asked).toEqual([]);
  });

  it("leaves the user's own dates", async () => {
    const { catalog } = await visited();
    catalog.setOwnDates(OWN);
    expect(catalog.change({ mode: "ignore" }).hasRemovedDates).toBe(false);
    expect(stored().dates).toEqual(OWN);
    expect(stored().sources.datesManual).toBe(true);
  });

  it("leaves own dates that could not be stored, but not the catalog's below them", async () => {
    const { catalog, dates } = await visited();
    const own = DATES.write(OWN);
    const { setItem } = Storage.prototype;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      text,
    ) {
      if (text === own) throw new Error("full");
      setItem.call(this, key, text);
    });
    expect(catalog.setOwnDates(OWN)).toBe(false);
    expect(catalog.change({ mode: "ignore" }).hasRemovedDates).toBe(false);
    flush();
    expect(dates.value()).toEqual(OWN);
    expect(stored()).toEqual({
      dates: null,
      sources: NO_DATES,
      locations: undefined,
    });
  });

  it("takes the dates off the grid also where nothing can be stored", async () => {
    const { catalog, dates } = await visited();
    refuse();
    expect(catalog.change({ mode: "ignore" })).toEqual({
      isStored: false,
      hasRemovedDates: false,
    });
    flush();
    expect(dates.value()).toBeNull();
    expect(catalog.setting().mode).toBe("ignore");
    expect(catalog.index()).toBeNull();
    await readAgain();
    expect(server.asked).toEqual([]);
  });

  it("back to a catalog that was ignored: it is searched as at the first time", async () => {
    const { catalog } = await visited();
    catalog.change({ mode: "ignore" });
    await settled();
    server.hold("index.json");
    catalog.change({ mode: "auto" });
    await settled();
    expect(catalog.isSearching()).toBe(true);
    await server.letGo();
    expect(catalog.isSearching()).toBe(false);
    expect(stored()).toEqual(FROM_NEWER);
  });

  it("by another tab is followed and writes nothing here", async () => {
    const { catalog, dates } = await visited();
    const events = [
      byAnotherTab(CATALOG, NOTHING),
      byAnotherTab(DATES, null),
      byAnotherTab(SOURCES, NO_DATES),
      byAnotherTab(CATALOG_MODE, "ignore"),
    ];
    const write = vi.spyOn(Storage.prototype, "setItem");
    for (const event of events) event();
    await settled();
    expect(catalog.setting().mode).toBe("ignore");
    expect(dates.value()).toBeNull();
    expect(write).not.toHaveBeenCalled();
    expect(server.asked).toEqual([]);
  });

  it("an answer of the old address says nothing of the new one", async () => {
    const { catalog } = await visited();
    server.fail(OTHER);
    server.hold("index.json");
    catalog.change({ url: OTHER });
    await settled();
    expect(catalog.isSearching()).toBe(true);
    await server.letGo();
    expect(catalog.isSearching()).toBe(false);
    expect(catalog.isUnreachable()).toBe(true);
  });
});

describe("what another tab has read", () => {
  const files = Object.fromEntries(
    Object.entries(NEWER_FILES)
      .slice(0, 3)
      .map(([path, data]) => [path, { hash: hashOfRaw(data), data }]),
  );
  const newer: Catalog = {
    index: indexFor(NEWER_FILES) as Catalog["index"],
    files,
  };
  const arrives = () => {
    byAnotherTab(CATALOG, newer)();
    const event = byAnotherTab(DATES, NEWER);
    byAnotherTab(SOURCES, noteOf(NEWER))();
    event();
  };

  it("is said here, too, once", async () => {
    const tab = await visited();
    const news = heard(tab);
    arrives();
    await readAgain();
    expect(news).toEqual([
      { dates: false, locations: true, degreePrograms: true },
      { dates: true, locations: false, degreePrograms: false },
    ]);
  });

  it("is not said of another catalog, also if a tab in the background hears of all only at the end", async () => {
    const tab = await visited();
    const news = heard(tab);
    server.serve(NEWER_FILES, OTHER);
    const events = [
      byAnotherTab(CATALOG, newer),
      byAnotherTab(DATES, NEWER),
      byAnotherTab(SOURCES, noteOf(NEWER)),
      byAnotherTab(CATALOG_URL, OTHER),
    ];
    for (const event of events) event();
    await settled();
    expect(tab.catalog.setting().url).toBe(OTHER);
    expect(news).toEqual([]);
  });

  it("is not said where the user has own files in its place", async () => {
    const tab = await visited();
    tab.own.setLocations([{ code: "KA" }]);
    tab.own.addDegreePrograms([{ name: "b-ei", modules: [] }]);
    tab.catalog.setOwnDates(OWN);
    const news = heard(tab);
    byAnotherTab(CATALOG, newer)();
    await readAgain();
    expect(news).toEqual([]);
    expect(tab.catalog.locations()).toEqual([{ code: "KA" }]);
    expect(tab.catalog.degreePrograms()).toEqual([
      { name: "B-EI", modules: [] },
    ]);
  });
});

describe("a browser that refuses to store", () => {
  /** How often the user is told */
  function told() {
    let count = 0;
    createRoot(() =>
      createEffect(isRefusing, (isRefusing) => void (isRefusing && count++)),
    );
    flush();
    return () => count;
  }

  it("dates of the catalog: each reading tries again, one message until a write works", async () => {
    const tab = await visited();
    const news = heard(tab);
    const count = told();
    const refusing = refuse(DATES.key);
    for (let time = 0; time < 3; time++) await readAgain();
    expect(
      refusing.mock.calls.filter(([key]) => key === DATES.key),
    ).toHaveLength(3);
    expect(count()).toBe(1);
    expect(tab.dates.value()).toEqual(NEWER);
    expect(stored()).toEqual({ ...FROM_NEWER, ...only(FROM_FIRST) });
    expect(news.some(({ dates }) => dates)).toBe(false);

    refusing.mockRestore();
    await readAgain();
    expect(stored()).toEqual(FROM_NEWER);
    refuse(CATALOG_MODE.key);
    tab.catalog.change({ mode: "freeze" });
    flush();
    expect(count()).toBe(2);
  });

  it("own dates without their note are not stored later either", async () => {
    const { catalog, dates } = await visited();
    refuse(SOURCES.key);
    catalog.setOwnDates(OWN);
    await readAgain();
    expect(dates.value()).toEqual(OWN);
    expect(stored()).toEqual({ ...FROM_NEWER, ...only(FROM_FIRST) });
  });

  it("dates of the catalog are not stored any more once another tab ignores it", async () => {
    const refusing = refuse(DATES.key);
    const { catalog, dates, own } = openTab();
    await settled();
    expect(dates.value()).toEqual(FIRST);

    refusing.mockRestore();
    byAnotherTab(CATALOG, NOTHING)();
    byAnotherTab(CATALOG_MODE, "ignore")();
    await settled();
    expect(catalog.isIgnored()).toBe(true);
    own.setLocations([{ code: "KA" }]);
    flush();
    expect(storedIn(DATES)).toBe(null);
  });
});

describe("the catalog's dates again", () => {
  async function withOwn() {
    const tab = await visited();
    tab.catalog.setOwnDates(OWN);
    return tab;
  }

  it("are asked for anew and taken", async () => {
    const tab = await withOwn();
    const news = heard(tab);
    expect(await tab.catalog.takeDates()).toBe("taken");
    flush();
    expect(tab.dates.value()).toEqual(NEWER);
    expect(only(stored() as typeof FROM_FIRST)).toEqual(only(FROM_NEWER));
    expect(news).toEqual([]);
  });

  it("do not come: the own ones stay, and the file is named", async () => {
    const { catalog } = await withOwn();
    const { "dates.json": _, ...without } = NEWER_FILES;
    server.serve(without);
    expect(await catalog.takeDates()).toEqual({ missing: "dates.json" });
    const moved = { "semester/dates.json": NEWER };
    const index = indexFor(moved);
    index.files[0].kind = "dates";
    server.serve({}, undefined, index);
    expect(await catalog.takeDates()).toEqual({
      missing: "semester/dates.json",
    });
    server.serve({ "dates.json": OWN }, undefined, indexFor(NEWER_FILES));
    expect(await catalog.takeDates()).toEqual({ missing: "dates.json" });
    expect(stored().dates).toEqual(OWN);
    expect(stored().sources.datesManual).toBe(true);
  });

  it("come although the service worker first gives the old ones it kept", async () => {
    const { catalog } = await withOwn();
    keepsOld("dates.json");
    expect(await catalog.takeDates()).toBe("taken");
    expect(stored().dates).toEqual(NEWER);
  });

  it.each<[string, (tab: Tab) => void]>([
    [
      "the catalog is ignored",
      ({ catalog }) => catalog.change({ mode: "ignore" }),
    ],
    ["another tab ignores it", () => byAnotherTab(CATALOG_MODE, "ignore")],
    ["the address is another", ({ catalog }) => catalog.change({ url: OTHER })],
    [
      "others are loaded",
      ({ catalog }) => catalog.setOwnDates(semester("2027-02-12")),
    ],
  ])("%s meanwhile: the answer is thrown away", async (_, act) => {
    const tab = await withOwn();
    server.hold("dates.json");
    const taken = tab.catalog.takeDates();
    await settled();
    act(tab);
    const { dates } = stored();
    await server.letGo();
    expect(await taken).toBe("dropped");
    expect(stored().dates).toEqual(dates);
    expect(stored().sources.datesManual).toBe(true);
  });

  it("are not replaced by a reading that began before", async () => {
    const { catalog } = await withOwn();
    server.serve(FILES);
    server.hold("index.json");
    comes("online");
    await settled();
    server.serve(NEWER_FILES);
    server.hold("nothing");
    expect(await catalog.takeDates()).toBe("taken");
    await server.letGo();
    expect(stored().dates).toEqual(NEWER);
  });
});

describe("a timetable", () => {
  const PATH = "timetables/EI/BEI3.timetable";
  const timetable = (names: string[], rejected: string[] = []): Timetable => ({
    name: "BEI3",
    origin: { kind: "catalog", path: "EI/BEI3.timetable" },
    rejected,
    entries: lessonsIn(names.map(lesson)).map((lesson) => ({
      lesson,
      isOn: true,
    })),
  });
  const offered = () =>
    indexFor(NEWER_FILES).files.find(({ path }) => path === PATH)!;

  it("stands as the catalog says", async () => {
    const own: Timetable = {
      ...timetable([]),
      name: "Own",
      origin: { kind: "local" },
    };
    const { catalog } = await visited(timetable(["MA3", "PHY"]), own);
    const standOf = (name: string) => {
      flush();
      return catalog.standOf({ name });
    };
    expect(standOf("BEI3")).toEqual({ standing: "current" });
    expect(standOf("Own")).toEqual({ standing: "own" });
    expect(standOf("gone")).toBeUndefined();
    await readAgain();
    expect(standOf("BEI3")).toEqual({ standing: "update", update: offered() });
    const network = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    comes("offline");
    expect(standOf("BEI3")?.standing).toBe("unreachable");
    network.mockRestore();
    const { [PATH]: _, ...without } = NEWER_FILES;
    server.serve(without);
    await readAgain();
    expect(standOf("BEI3")).toEqual({ standing: "gone" });
    catalog.change({ mode: "ignore" });
    expect(standOf("BEI3")).toEqual({ standing: "ignored" });
    expect(standOf("Own")).toEqual({ standing: "own" });
  });

  it("comes with its lessons if it is the one listed", async () => {
    const { catalog } = await visited();
    expect(await catalog.lessonsOf(offered() as never)).toEqual(
      lessonsIn([lesson("MA3")]),
    );
    expect(
      await catalog.lessonsOf({ ...offered(), hash: "another0" } as never),
    ).toBeUndefined();
    expect(
      await catalog.lessonsOf({ ...offered(), path: "timetables/x" } as never),
    ).toBeUndefined();
  });

  it("comes although the service worker first gives the old one it kept", async () => {
    const { catalog } = await visited();
    keepsOld(PATH);
    expect(await catalog.lessonsOf(offered() as never)).toEqual(
      lessonsIn([lesson("MA3")]),
    );
  });

  it("is asked for three times at most where only another one comes", async () => {
    const { catalog } = await visited();
    const other = { ...offered(), hash: "another0" } as never;
    expect(await catalog.lessonsOf(other)).toBeUndefined();
    expect(server.asked).toEqual([PATH, PATH, PATH]);
  });

  it.each([
    ["the catalog is ignored", { mode: "ignore" }],
    ["the address is another", { url: OTHER }],
  ] as const)("does not if %s meanwhile", async (_, change) => {
    const { catalog } = await visited();
    server.hold(PATH);
    const lessons = catalog.lessonsOf(offered() as never);
    catalog.change(change);
    await server.letGo();
    expect(await lessons).toBeUndefined();
  });
});

describe("the catalog is read again", () => {
  const indexes = () =>
    server.asked.filter((path) => path === "index.json").length;

  it("as the app comes back after a minute, and every five in front", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    try {
      await visited();
      vi.setSystemTime(Date.now() + 59_000);
      comes("visibilitychange", document);
      await settled();
      expect(indexes()).toBe(0);
      vi.setSystemTime(Date.now() + 1000);
      comes("visibilitychange", document);
      await settled();
      expect(indexes()).toBe(1);
      vi.advanceTimersByTime(300_000);
      await settled();
      expect(indexes()).toBe(2);
      vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      vi.advanceTimersByTime(600_000);
      comes("visibilitychange", document);
      await settled();
      expect(indexes()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("at once for who looks for timetables, but not twice at a time", async () => {
    const { catalog } = await visited();
    catalog.ask();
    catalog.ask();
    comes("online");
    await settled();
    expect(indexes()).toBe(1);
  });
});
