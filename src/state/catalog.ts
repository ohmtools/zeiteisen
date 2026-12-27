import { makeEventListener } from "@solid-primitives/event-listener";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import { locationsIn } from "~/lib/buildings";
import { ownAddress } from "~/lib/catalog/addresses";
import { areDatesNews, datesFrom } from "~/lib/catalog/dates";
import { firstOf, readIndex } from "~/lib/catalog/entries";
import { createReadings } from "~/lib/catalog/moments";
import { newsIn, wantedFiles } from "~/lib/catalog/refresh";
import { requested, requestedAs } from "~/lib/catalog/requests";
import {
  type Asked,
  dropsCatalog,
  isSearching,
  isUnreachable,
  type Setting,
  type Standing,
  standingOf,
} from "~/lib/catalog/state";
import { lessonsIn } from "~/lib/catalog/timetables";
import { type CatalogFile, NOTHING } from "~/lib/model/catalog";
import { hashOf } from "~/lib/model/hash";
import type { Lesson } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { degreePrograms } from "~/lib/modules";
import { updateFor } from "~/lib/updates";

import { createHeld } from "./catalog-held";
import { createOnline } from "./online";
import type { OwnFiles } from "./own-files";
import type { Stored } from "./stored";

const FIVE_MINUTES = 300_000;

/** From the root of the app, not from the page: a link opens on `/s/`. */
export const appCatalog = () =>
  new URL(
    import.meta.env.VITE_CATALOG_URL || `${import.meta.env.BASE_URL}catalog/`,
    location.href,
  ).href;

const at = (path: string, { url }: Setting) =>
  requested(path, url ?? appCatalog());
/** The file that the index lists; `undefined`: it did not come, or another one. */
const asListed = <T>(
  file: CatalogFile,
  { url }: Setting,
  read: (json: unknown, file: CatalogFile) => T | undefined,
) => requestedAs(file.path, url ?? appCatalog(), (json) => read(json, file));
const indexAt = async (setting: Setting) =>
  readIndex(await at("index.json", setting));

/** What of the catalog became another here, also if another tab has read it */
export interface News {
  dates: boolean;
  locations: boolean;
  degreePrograms: boolean;
}

/** What the catalog says of a timetable */
interface Stand {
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
  const held = createHeld(dates);
  const { copies, sources, setting, latestSetting } = held;
  /** The last answer since the app was opened */
  const [asked, setAsked] = createSignal<Asked | null>(null);
  /** The index is on its way. */
  const [isAsking, setAsking] = createSignal(false);
  const [news, setNews] = createSignal<News>();
  const isOnline = createOnline();

  /** Whoever has changed something meanwhile, here or in another tab, is right against the answer. */
  async function read(isCurrent: () => boolean): Promise<boolean> {
    const before = held.now();
    const { setting } = before;
    const isStillAsked = () => isCurrent() && held.isSettingOf(before);

    setAsking(true);
    const index = await indexAt(setting);
    // Another reading has begun, or is about to.
    if (!isStillAsked()) return true;
    // The timetables can be offered before the small files are there.
    const listed =
      index && held.keepFiles(before.copies, index, new Map(), setting);
    setAsked({ url: setting.url, ok: !!index });
    setAsking(false);
    if (!index) return false;
    if (!listed) return true;

    const paths = wantedFiles(listed, index, setting.mode);
    const files = await Promise.all(paths.map((path) => at(path, setting)));
    const came = files.flatMap((file, i) =>
      file === undefined ? [] : [[paths[i], file] as const],
    );
    if (!isStillAsked()) return true;
    const catalog = held.keepFiles(listed, index, new Map(came), setting);
    if (catalog && held.areDatesOf(before)) held.keepDatesOf(catalog, setting);
    return came.length === paths.length;
  }

  const readings = createReadings({
    isWanted: () => latestSetting().mode !== "ignore",
    read,
  });
  createEffect(setting, (after, before) => {
    if (before && dropsCatalog(before, after)) {
      setAsked(null);
      held.dropRefusedDates();
    }
    readings.beginAnew();
  });
  const remind = () => {
    if (document.visibilityState === "visible") readings.remind();
  };
  makeEventListener(window, "online", readings.reconnect);
  makeEventListener(document, "visibilitychange", remind);
  const timer = setInterval(remind, FIVE_MINUTES);
  onCleanup(() => clearInterval(timer));

  /** From which address what is there came: another catalog has no news of this one. */
  const from = { copies: setting().url, sources: setting().url };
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
      // Not `setting()`: another tab's address may be heard of after its copies.
      const { url } = latestSetting();
      const isSameCatalog = (one: keyof typeof from) => {
        const isSame = now[one] === before[one] || from[one] === url;
        if (now[one] !== before[one]) from[one] = url;
        return isSame;
      };
      const areCopiesNews = isSameCatalog("copies") && now.areCopiesStored;
      const areSourcesNews = isSameCatalog("sources") && now.areDatesStored;
      const files = newsIn(before.copies, now.copies, now.own);
      const news = {
        dates:
          areSourcesNews &&
          areDatesNews(before.sources, now.sources, now.copies.index),
        locations: areCopiesNews && files.locations,
        degreePrograms: areCopiesNews && files.degreePrograms,
      };
      if (Object.values(news).some(Boolean)) setNews(news);
    },
  );

  const isIgnored = () => setting().mode === "ignore";
  /** Nothing of an ignored catalog is used, whatever lies there. */
  const used = createMemo(() => (isIgnored() ? NOTHING : copies.value()));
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
              ? updateFor(timetable, hash, catalog.index)
              : undefined;
          return [timetable.name, { standing, update } satisfies Stand];
        }),
      );
    },
    { lazy: true },
  );

  return {
    setting,
    isIgnored,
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
    isSearching: () => isSearching(setting(), asked(), isAsking()),
    isUnreachable: () => isUnreachable(setting(), asked(), index()),
    /** Another object with each; the first of anything is none. */
    news,
    /** Where the user's own catalog is, `null`: it is the app's. */
    ownAddress: () => ownAddress(setting().url, appCatalog()),
    /** How a timetable of the open profile stands */
    standOf: ({ name }: Pick<Timetable, "name">) => stands().get(name),

    /** Somebody looks for timetables: reads it at once, if that is not under way. */
    ask: readings.ask,

    /** `undefined`: did not come, is not what the index lists, or the catalog was taken away meanwhile */
    async lessonsOf(file: CatalogFile): Promise<Lesson[] | undefined> {
      const setting = latestSetting();
      if (setting.mode === "ignore") return;
      const lessons = await asListed(file, setting, lessonsIn);
      return dropsCatalog(setting, latestSetting()) ? undefined : lessons;
    },

    change: held.change,
    setOwnDates: held.setOwnDates,

    /** The catalog's dates again, asked for anew. `"dropped"`: something else was wanted meanwhile. `"refused"`: by the browser. */
    async takeDates(): Promise<
      "taken" | "refused" | "dropped" | { missing: string }
    > {
      const before = held.now();
      if (before.setting.mode === "ignore") return "dropped";
      const file = firstOf("dates", await indexAt(before.setting));
      const semester =
        file && (await asListed(file, before.setting, datesFrom));
      if (!held.isSettingOf(before) || !held.areDatesOf(before))
        return "dropped";
      if (!semester) return { missing: file?.path ?? "dates.json" };
      return held.keepDates(semester, file) ? "taken" : "refused";
    },
  };
}

export type CatalogState = ReturnType<typeof createCatalog>;
