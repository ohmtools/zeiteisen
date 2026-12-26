import type {
  Catalog,
  CatalogFile,
  CatalogIndex,
  CatalogMode,
  Sources,
} from "~/lib/model/catalog";
import { read } from "~/lib/model/checks";
import { hashOfFile } from "~/lib/model/hash";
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

/** What came for this entry, if it is just that and can be read */
export const datesFrom = (json: unknown, { hash }: CatalogFile) =>
  json !== undefined && hashOfFile(json) === hash
    ? read(SemesterSchema, json)
    : undefined;

/** The dates that the index announces, if they are among the copies */
export function datesIn({ index, files }: Catalog): Semester | undefined {
  const file = firstOf("dates", index);
  return file && datesFrom(files[file.path]?.data, file);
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
