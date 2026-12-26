import { entryOf } from "./catalog/entries";
import { formerPlaces } from "./differences";
import type { CatalogFile, CatalogIndex } from "./model/catalog";
import type { Lesson } from "./model/lesson";
import type { Timetable } from "./model/profile";

/**
 * The version that the catalog has instead, unless the user has refused it. `hash`: of the timetable as
 * it is now
 */
export function updateFor(
  { origin, rejected }: Pick<Timetable, "origin" | "rejected">,
  hash: string,
  index: CatalogIndex | null,
): CatalogFile | undefined {
  const file = entryOf(origin, index);
  return file && file.hash !== hash && !rejected.includes(file.hash)
    ? file
    : undefined;
}

/** What did not change stays on or off, what is new or changed is on: it has to be seen. */
export function updated(timetable: Timetable, lessons: Lesson[]): Timetable {
  const before = timetable.entries;
  const places = formerPlaces(
    before.map(({ lesson }) => lesson),
    lessons,
  );
  return {
    ...timetable,
    entries: lessons.map((lesson, i) => {
      const place = places[i];
      return place === undefined
        ? { lesson, isOn: true }
        : { ...before[place], lesson };
    }),
  };
}

/** This version is not offered again. */
export const refusing = (timetable: Timetable, { hash }: CatalogFile) => ({
  ...timetable,
  rejected: [...timetable.rejected, hash],
});
