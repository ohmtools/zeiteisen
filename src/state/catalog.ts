import { makeEventListener } from "@solid-primitives/event-listener";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import { locationsIn } from "~/lib/buildings";
import {
  areDatesNews,
  datesFrom,
  datesIn,
  wantedDates,
} from "~/lib/catalog/dates";
import { firstOf, readIndex } from "~/lib/catalog/entries";
import { createReadings } from "~/lib/catalog/moments";
import { newsIn, refreshed, wantedFiles } from "~/lib/catalog/refresh";
import { requested } from "~/lib/catalog/requests";
import {
  type Asked,
  dropsCatalog,
  isSameSetting,
  isSearching,
  isUnreachable,
  type Setting,
  type Standing,
  standingOf,
} from "~/lib/catalog/state";
import { lessonsIn } from "~/lib/catalog/timetables";
import { forgetCopies } from "~/lib/catalog/worker";
import { readText, storeTogether } from "~/lib/device";
import type {
  Catalog,
  CatalogFile,
  CatalogIndex,
  Sources,
} from "~/lib/model/catalog";
import { hashOf } from "~/lib/model/hash";
import type { Lesson } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { degreePrograms } from "~/lib/modules";
import { shared } from "~/lib/shared";
import {
  CATALOG,
  CATALOG_MODE,
  CATALOG_URL,
  DATES,
  SOURCES,
} from "~/lib/storage";
import { updateFor } from "~/lib/updates";

import type { OwnFiles } from "./own-files";
import { changeTogether, createStored, type Stored } from "./stored";

const FIVE_MINUTES = 300_000;
const NOTHING: Catalog = { index: null, files: {} };
const NO_DATES: Sources = { dates: null, datesManual: false };

/** From the root of the app, not from the page: a link opens on `/s/`. */
export const appCatalog = () =>
  new URL(`${import.meta.env.BASE_URL}catalog/`, location.href).href;

/** Read from the storage again: the event of another tab can come later than an answer. */
function latest<T>(stored: Stored<T>): T {
  let found!: T;
  stored.step((now) => (found = now));
  return found;
}

/** What of the catalog became another here, also if another tab has read it */
export interface News {
  dates: boolean;
  locations: boolean;
  degreePrograms: boolean;
}

/** What the catalog says of a timetable */
export interface Stand {
  standing: Standing;
  /** The version that is offered */
  update?: CatalogFile;
}

interface Options {
  dates: Stored<Semester | null>;
  /** Of the open profile */
  timetables: Accessor<Timetable[]>;
  /** The user's own files, which stand in place of the catalog's */
  own: Pick<OwnFiles, "locations" | "degreePrograms">;
}

export function createCatalog({ dates, timetables, own }: Options) {
  const copies = createStored(CATALOG);
  const mode = createStored(CATALOG_MODE);
  const url = createStored(CATALOG_URL);
  const sources = createStored(SOURCES);

  const setting = createMemo<Setting>(
    () => ({ mode: mode.value(), url: url.value() }),
    { equals: isSameSetting },
  );
  const latestSetting = (): Setting => ({
    mode: latest(mode),
    url: latest(url),
  });
  /** The last answer since the app was opened */
  const [asked, setAsked] = createSignal<Asked | null>(null);
  const [isOnline, setOnline] = createSignal(navigator.onLine);
  const [news, setNews] = createSignal<News>();

  const at = (path: string, { url }: Setting) =>
    requested(path, url ?? appCatalog());
  const indexAt = async (setting: Setting) =>
    readIndex(await at("index.json", setting));

  const keepDates = (semester: Semester, { path, hash }: CatalogFile) =>
    changeTogether(
      dates.step((now) => shared(now, semester)),
      sources.step((now) =>
        shared(now, { dates: { path, hash }, datesManual: false }),
      ),
    );

  function keepDatesOf(catalog: Catalog, { mode }: Setting) {
    const noted = latest(sources);
    // A note without dates, or one that could not be stored: they are still to come.
    const isThere = latest(dates) && !sources.isRefused();
    const file = wantedDates(
      isThere ? noted : { ...noted, dates: null },
      catalog.index,
      mode,
    );
    const semester = file && datesIn(catalog);
    if (semester) keepDates(semester, file);
  }

  /** `undefined`: another tab has stored something since `held`. */
  function keepFiles(
    held: Catalog,
    index: CatalogIndex,
    came: Map<string, unknown>,
    { mode }: Setting,
  ) {
    if (latest(copies) !== held) return;
    copies.change((now) => shared(now, refreshed(now, index, came, mode)));
    return latest(copies);
  }

  const heldNow = () => ({
    setting: latestSetting(),
    copies: latest(copies),
    dates: latest(dates),
    sources: latest(sources),
  });
  type Held = ReturnType<typeof heldNow>;
  const isSettingOf = ({ setting }: Held) =>
    isSameSetting(setting, latestSetting());
  const areDatesOf = (before: Held) =>
    latest(dates) === before.dates && latest(sources) === before.sources;

  /** Whoever has changed something meanwhile, here or in another tab, is right against the answer. */
  async function read(isCurrent: () => boolean) {
    const before = heldNow();
    const { setting } = before;
    const isStillAsked = () => isCurrent() && isSettingOf(before);

    const index = await indexAt(setting);
    if (!isStillAsked()) return;
    // The timetables can be offered before the small files are there.
    const held = index && keepFiles(before.copies, index, new Map(), setting);
    setAsked({ url: setting.url, ok: !!index });
    if (!index || !held) return;

    const paths = wantedFiles(held, index, setting.mode);
    const files = await Promise.all(paths.map((path) => at(path, setting)));
    const came = files.flatMap((file, i) =>
      file === undefined ? [] : [[paths[i], file] as const],
    );
    if (!isStillAsked()) return;
    const now = keepFiles(held, index, new Map(came), setting);
    if (now && areDatesOf(before)) keepDatesOf(now, setting);
  }

  const readings = createReadings({
    isWanted: () => latest(mode) !== "ignore",
    read,
  });
  createEffect(setting, (after, before) => {
    if (before && dropsCatalog(before, after)) setAsked(null);
    readings.beginAnew();
  });
  makeEventListener(window, "online", () => {
    setOnline(true);
    readings.ask();
  });
  makeEventListener(window, "offline", () => void setOnline(false));
  const remind = () => {
    if (document.visibilityState === "visible") readings.remind();
  };
  makeEventListener(document, "visibilitychange", remind);
  const timer = setInterval(remind, FIVE_MINUTES);
  onCleanup(() => clearInterval(timer));

  createEffect(
    () => ({
      copies: copies.value(),
      areCopiesStored: !copies.isRefused(),
      sources: sources.value(),
      areDatesStored: !sources.isRefused(),
      own: {
        hasLocations: own.locations() !== null,
        degreePrograms: own.degreePrograms().map(({ name }) => name),
      },
    }),
    (now, before) => {
      if (!before) return;
      const files = newsIn(before.copies, now.copies, now.own);
      const news = {
        dates:
          now.areDatesStored &&
          areDatesNews(before.sources, now.sources, now.copies.index),
        locations: now.areCopiesStored && files.locations,
        degreePrograms: now.areCopiesStored && files.degreePrograms,
      };
      if (Object.values(news).some(Boolean)) setNews(news);
    },
  );

  /** `true`: there were some, and they are gone for good. The user's own stay. */
  function dropDates() {
    const semester = latest(dates);
    const noted = latest(sources);
    if (noted.datesManual) {
      dropDatesBelow(semester, noted);
      return false;
    }
    if (!noted.dates) return false;
    const areGone = changeTogether(
      dates.step(() => null),
      sources.step(() => NO_DATES),
    );
    return areGone && semester !== null;
  }

  /** Where the browser has refused the user's own the catalog's still lie, and would be back at the next start. */
  function dropDatesBelow(semester: Semester | null, noted: Sources) {
    const { datesManual } = SOURCES.read(readText(SOURCES.key));
    if (datesManual) return;
    storeTogether({
      [DATES.key]: DATES.write(null),
      [SOURCES.key]: SOURCES.write(NO_DATES),
    });
    changeTogether(
      dates.step(() => semester),
      sources.step(() => noted),
    );
  }

  /** In `ignore` nothing of the catalog is used, whatever lies there. */
  const used = createMemo(() =>
    setting().mode === "ignore" ? NOTHING : copies.value(),
  );
  const index = () => used().index;

  /** Only those of the catalog, each reckoned anew when its lessons change */
  const hashes = createMemo<Map<string, { lessons: Lesson[]; hash: string }>>(
    (before) =>
      new Map(
        timetables().flatMap(({ name, origin, entries }) => {
          if (origin.kind === "local") return [];
          const lessons = entries.map(({ lesson }) => lesson);
          const former = before?.get(name);
          const isSame =
            former?.lessons.length === lessons.length &&
            lessons.every((lesson, i) => lesson === former.lessons[i]);
          return [[name, isSame ? former : { lessons, hash: hashOf(lessons) }]];
        }),
      ),
    { lazy: true },
  );

  const stands = createMemo(
    () => {
      const catalog = {
        setting: setting(),
        isOnline: isOnline(),
        index: index(),
        asked: asked(),
      };
      return new Map(
        timetables().map((timetable) => {
          const hash = hashes().get(timetable.name)?.hash ?? "";
          const standing = standingOf(timetable, hash, catalog);
          const update =
            standing === "update"
              ? updateFor(timetable, hash, index())
              : undefined;
          return [timetable.name, { standing, update } satisfies Stand];
        }),
      );
    },
    { lazy: true },
  );

  return {
    setting,
    isIgnored: () => setting().mode === "ignore",
    sources: sources.value,
    index,
    /** What the device holds: the last index and the small files as they came */
    copies: used,
    /** The user's own or the catalog's */
    locations: createMemo(() => own.locations() ?? locationsIn(used()), {
      lazy: true,
    }),
    /** The catalog's, and in place of those of the same name the user's own */
    degreePrograms: createMemo(
      () => degreePrograms(used(), own.degreePrograms()),
      { lazy: true },
    ),
    isOnline,
    isSearching: () => isSearching(setting(), asked()),
    isUnreachable: () => isUnreachable(setting(), asked(), index()),
    /** Another object with each; the first of anything is none. */
    news,
    /** How a timetable of the open profile stands */
    standOf: ({ name }: Pick<Timetable, "name">) => stands().get(name),

    /** Somebody looks for timetables: reads it at once, if that is not under way. */
    ask: readings.ask,

    /** `undefined`: did not come, is not what the index lists, or the catalog was taken away meanwhile */
    async lessonsOf(file: CatalogFile): Promise<Lesson[] | undefined> {
      const setting = latestSetting();
      if (setting.mode === "ignore") return;
      const lessons = lessonsIn(await at(file.path, setting), file);
      return dropsCatalog(setting, latestSetting()) ? undefined : lessons;
    },

    /**
     * Takes away what the old setting has brought, if it does not fit any more. `hasRemovedDates`: the user
     * loses dates by it, and no others are about to come.
     */
    change(next: Partial<Setting>) {
      const before = latestSetting();
      const after = { ...before, ...next };
      let hasRemovedDates = false;
      // Before the setting: who reads it as the new one must not find the old catalog's.
      if (dropsCatalog(before, after)) {
        copies.change((now) => shared(now, NOTHING));
        void forgetCopies();
        hasRemovedDates = dropDates() && after.mode === "ignore";
      }
      const isStored = changeTogether(
        mode.step(() => after.mode),
        url.step(() => after.url),
      );
      return { isStored, hasRemovedDates };
    },

    /** Loaded by the user: the catalog keeps its hands off them from now on. */
    setOwnDates: (semester: Semester) =>
      changeTogether(
        dates.step(() => semester),
        sources.step((now) => shared(now, { ...now, datesManual: true })),
      ),

    /** The catalog's dates again, asked for anew. `"dropped"`: something else was wanted meanwhile. */
    async takeDates(): Promise<"taken" | "dropped" | { missing: string }> {
      const before = heldNow();
      if (before.setting.mode === "ignore") return "dropped";
      const file = firstOf("dates", await indexAt(before.setting));
      const semester =
        file && datesFrom(await at(file.path, before.setting), file);
      if (!isSettingOf(before) || !areDatesOf(before)) return "dropped";
      if (!semester) return { missing: file?.path ?? "dates.json" };
      keepDates(semester, file);
      return "taken";
    },
  };
}

export type CatalogState = ReturnType<typeof createCatalog>;
