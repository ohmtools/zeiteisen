import type {
  Catalog,
  CatalogFile,
  CatalogIndex,
  CatalogMode,
  Sources,
} from "~/lib/model/catalog";
import { read } from "~/lib/model/checks";
import { hashOfFile } from "~/lib/model/hash";
import { SemesterSchema } from "~/lib/model/semester";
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

/** The dates among the copies with their entry: the ones that the index announces, if frozen the ones kept */
export function datesIn({ index, files }: Catalog, mode: CatalogMode) {
  const listed = firstOf("dates", index);
  const copy = listed && files[listed.path];
  if (!copy) return undefined;
  const file = mode === "freeze" ? { ...listed, hash: copy.hash } : listed;
  const semester = datesFrom(copy.data, file);
  return semester && { semester, file };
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
