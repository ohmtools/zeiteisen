import type {
  Catalog,
  CatalogIndex,
  CatalogMode,
  Sources,
} from "~/lib/model/catalog";
import { read } from "~/lib/model/checks";
import { type Semester, SemesterSchema } from "~/lib/model/semester";
import { firstOf } from "./entries";

/** The entry whose dates replace those in use: never the user's own */
export function wantedDates(
  { dates, datesManual }: Sources,
  index: CatalogIndex | null,
  mode: CatalogMode,
) {
  const file = firstOf("dates", index);
  const isThere =
    dates &&
    (mode === "freeze" ||
      (dates.path === file?.path && dates.hash === file.hash));
  return datesManual || isThere ? undefined : file;
}

/** The dates that the index announces, if the copy is just these and can be read */
export function datesIn({ index, files }: Catalog): Semester | undefined {
  const file = firstOf("dates", index);
  const copy = file && files[file.path];
  return copy?.hash === file?.hash
    ? read(SemesterSchema, copy?.data)
    : undefined;
}

/** Whether dates of the catalog became others that it has. The first ones are no news. */
export const areDatesNews = (
  before: Sources,
  after: Sources,
  index: CatalogIndex | null,
) =>
  !before.datesManual &&
  !after.datesManual &&
  !!before.dates &&
  !!after.dates &&
  after.dates.hash !== before.dates.hash &&
  after.dates.hash === firstOf("dates", index)?.hash;
