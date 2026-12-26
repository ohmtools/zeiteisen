import { offersIn } from "~/lib/catalog/entries";
import type { CatalogIndex } from "~/lib/model/catalog";
import { hashOf } from "~/lib/model/hash";
import type { Profile } from "~/lib/model/profile";

/**
 * The timetables that whoever gets the link needs as files. The link does not say where the user's own
 * catalog is, so then it is all of them.
 */
export function filesFor(
  { timetables }: Profile,
  index: CatalogIndex | null,
  hasOwnCatalog: boolean,
) {
  if (hasOwnCatalog) return timetables;
  const listed = new Set(offersIn(index).map(({ file }) => file.hash));
  return timetables.filter(
    ({ entries }) => !listed.has(hashOf(entries.map(({ lesson }) => lesson))),
  );
}
