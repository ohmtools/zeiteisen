import { createMemo } from "solid-js";

import { datesIn, wantedDates } from "~/lib/catalog/dates";
import { refreshed } from "~/lib/catalog/refresh";
import { dropsCatalog, isSameSetting, type Setting } from "~/lib/catalog/state";
import { forgetCopies } from "~/lib/catalog/worker";
import { readText, storeTogether } from "~/lib/device";
import type {
  Catalog,
  CatalogFile,
  CatalogIndex,
  Sources,
} from "~/lib/model/catalog";
import type { Semester } from "~/lib/model/semester";
import { shared } from "~/lib/shared";
import {
  CATALOG,
  CATALOG_MODE,
  CATALOG_URL,
  DATES,
  SOURCES,
} from "~/lib/storage";

import {
  changeTogether,
  createStored,
  type Stored,
  takeStored,
} from "./stored";

export const NOTHING: Catalog = { index: null, files: {} };
const NO_DATES: Sources = { dates: null, datesManual: false };

/** What the device holds of the catalog and which one is asked for, with every change of it */
export function createHeld(dates: Stored<Semester | null>) {
  const copies = createStored(CATALOG);
  const mode = createStored(CATALOG_MODE);
  const url = createStored(CATALOG_URL);
  const sources = createStored(SOURCES);

  const latestSetting = (): Setting => ({
    mode: mode.latest(),
    url: url.latest(),
  });
  /** All of it at one moment, to see later whether something else has changed it since */
  const now = () => ({
    setting: latestSetting(),
    copies: copies.latest(),
    dates: dates.latest(),
    sources: sources.latest(),
  });
  type Moment = ReturnType<typeof now>;

  /** `undefined`: another tab has stored something since `held`. */
  function keepFiles(
    held: Catalog,
    index: CatalogIndex,
    came: Map<string, unknown>,
    { mode }: Setting,
  ) {
    if (copies.latest() !== held) return;
    copies.change((now) => shared(now, refreshed(now, index, came, mode)));
    return copies.latest();
  }

  const keepDates = (semester: Semester, { path, hash }: CatalogFile) =>
    changeTogether(
      dates.step((now) => shared(now, semester)),
      sources.step((now) =>
        shared(now, { dates: { path, hash }, datesManual: false }),
      ),
    );

  /** If they are newer and the user has none of their own */
  function keepDatesOf(catalog: Catalog, { mode }: Setting) {
    const noted = sources.latest();
    // A note without dates, or one that could not be stored: they are still to come.
    const isThere = dates.latest() && !sources.isRefused();
    const isWanted = wantedDates(
      isThere ? noted : { ...noted, dates: null },
      catalog.index,
      mode,
    );
    const found = isWanted && datesIn(catalog, mode);
    if (found) keepDates(found.semester, found.file);
  }

  /** `true`: there were some, and they are gone for good. The user's own stay. */
  function dropDates() {
    const semester = dates.latest();
    const noted = sources.latest();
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

  /** Another tab has dropped the catalog: its dates that only this tab holds, as the browser refused them, go, too. */
  function dropRefusedDates() {
    const { dates, datesManual } = sources.latest();
    if (dates && !datesManual) takeStored([DATES.key, SOURCES.key]);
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

  return {
    copies,
    sources,
    setting: createMemo<Setting>(
      () => ({ mode: mode.value(), url: url.value() }),
      { equals: isSameSetting },
    ),
    latestSetting,
    now,
    isSettingOf: ({ setting }: Moment) =>
      isSameSetting(setting, latestSetting()),
    areDatesOf: (before: Moment) =>
      dates.latest() === before.dates && sources.latest() === before.sources,
    keepFiles,
    keepDates,
    keepDatesOf,
    dropRefusedDates,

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
  };
}
