import * as v from "valibot";

import {
  type CatalogFile,
  CatalogFileSchema,
  type CatalogIndex,
  type FileKind,
} from "~/lib/model/catalog";
import { read, record } from "~/lib/model/checks";
import { nameInFile } from "~/lib/model/naming";
import type { Origin } from "~/lib/model/profile";

const TIMETABLES = "timetables/";

const IndexSchema = record({
  version: v.literal(1),
  generated: v.optional(v.string()),
  files: v.optional(v.array(v.unknown()), () => []),
});

/**
 * [format] The `index.json` a server sends, `null` if it is none. An entry that is wrong or of a kind
 * of a later version is left out alone.
 */
export function readIndex(json: unknown): CatalogIndex | null {
  const index = read(IndexSchema, json);
  if (!index) return null;
  const files = index.files.flatMap(
    (file) => read(CatalogFileSchema, file) ?? [],
  );
  return { ...index, files };
}

const filesOf = (kind: FileKind, index: CatalogIndex | null) =>
  index?.files.filter((file) => file.kind === kind) ?? [];

/** Dates and locations: the first one counts. */
export const firstOf = (
  kind: "dates" | "locations",
  index: CatalogIndex | null,
): CatalogFile | undefined => filesOf(kind, index)[0];

/** A timetable the catalog offers */
export interface Offer {
  /** As its file is called: not repaired yet, and it may be empty */
  name: string;
  origin: Extract<Origin, { kind: "catalog" }>;
  file: CatalogFile;
}

export const offersIn = (index: CatalogIndex | null): Offer[] =>
  filesOf("timetables", index)
    .filter(({ path }) => path.startsWith(TIMETABLES) && path !== TIMETABLES)
    .map((file) => ({
      name: nameInFile(file.path),
      origin: { kind: "catalog", path: file.path.slice(TIMETABLES.length) },
      file,
    }));

/** What the catalog has now where a timetable came from */
export const entryOf = (origin: Origin, index: CatalogIndex | null) =>
  origin.kind === "catalog"
    ? filesOf("timetables", index).find(
        ({ path }) => path === TIMETABLES + origin.path,
      )
    : undefined;

/** By the name that lessons use. They stand right below `degrees/`. */
export const degreeProgramsIn = (index: CatalogIndex | null) =>
  filesOf("degrees", index).flatMap((file) => {
    const [, name] = /^degrees\/([^/]+)\.degree$/s.exec(file.path) ?? [];
    return name === undefined ? [] : [{ name, file }];
  });
