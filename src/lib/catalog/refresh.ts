import type {
  Catalog,
  CatalogIndex,
  CatalogMode,
  FileKind,
} from "~/lib/model/catalog";
import { read } from "~/lib/model/checks";
import { ModulesSchema } from "~/lib/model/degree-programs";
import { hashOfFile } from "~/lib/model/hash";
import { LocationsSchema } from "~/lib/model/locations";
import { spelledAsIn } from "~/lib/modules";
import { degreeProgramsIn, firstOf } from "./entries";

/** All but the timetables, which are never kept */
const smallFiles = (index: CatalogIndex | null) =>
  index?.files.filter(({ kind }) => kind !== "timetables") ?? [];

/** The paths of the files that the device needs */
export function wantedFiles(
  { files }: Catalog,
  index: CatalogIndex,
  mode: CatalogMode,
): string[] {
  const wanted = smallFiles(index).filter(({ path, hash }) =>
    mode === "freeze" ? !files[path] : files[path]?.hash !== hash,
  );
  return [...new Set(wanted.map(({ path }) => path))];
}

/** Dates are kept as they came: whether they can be read is asked when they are taken. */
const isReadable = (kind: FileKind, data: unknown) =>
  kind === "dates" ||
  !!read<unknown>(kind === "degrees" ? ModulesSchema : LocationsSchema, data);

/**
 * What the device holds with this index and with what came, by path. A file that did not come or cannot
 * be read leaves the old copy.
 */
export function refreshed(
  held: Catalog,
  index: CatalogIndex,
  came: Map<string, unknown>,
  mode: CatalogMode,
): Catalog {
  const listed = new Set(index.files.map(({ path }) => path));
  const kept =
    mode === "freeze"
      ? smallFiles(held.index).filter(
          ({ path }) => held.files[path] && !listed.has(path),
        )
      : [];
  const files = [...kept, ...index.files];
  const copies = smallFiles({ ...index, files }).flatMap(({ path, kind }) => {
    const data = came.get(path);
    const hash =
      came.has(path) && isReadable(kind, data) ? hashOfFile(data) : undefined;
    const copy = hash === undefined ? held.files[path] : { hash, data };
    return copy ? [[path, copy] as const] : [];
  });
  return { index: { ...index, files }, files: Object.fromEntries(copies) };
}

/** The user's own files, which stand in place of the catalog's */
export interface Own {
  hasLocations: boolean;
  /** By name */
  degreePrograms: string[];
}

/** Whether a copy in use became another one. The first one is no news. */
export function newsIn(before: Catalog, after: Catalog, own: Own) {
  const isNew = (path: string | undefined, former = path) =>
    path !== undefined &&
    former !== undefined &&
    !!before.files[former] &&
    !!after.files[path] &&
    before.files[former].hash !== after.files[path].hash;
  const programs = degreeProgramsIn(after.index);
  const replaced = spelledAsIn(
    programs.map(({ name }) => name),
    own.degreePrograms,
  );
  return {
    locations:
      !own.hasLocations &&
      isNew(
        firstOf("locations", after.index)?.path,
        firstOf("locations", before.index)?.path,
      ),
    degreePrograms: programs.some(
      ({ name, file }) => !replaced.includes(name) && isNew(file.path),
    ),
  };
}
