import * as v from "valibot";

import { isDay } from "~/lib/days";
import { address, filledText, record } from "./checks";

const FILE_KINDS = ["locations", "dates", "degrees", "timetables"] as const;
export type FileKind = (typeof FILE_KINDS)[number];

/** `path`: below the catalog's address */
export interface CatalogFile {
  path: string;
  kind: FileKind;
  hash: string;
  /** `"2026-11-30T12:00:00.000Z"` */
  modified?: string;
}

export interface CatalogIndex {
  version: 1;
  generated?: string;
  files: CatalogFile[];
}

/** What the device holds of the catalog: `files` by path, as they came */
export interface Catalog {
  index: CatalogIndex | null;
  files: Record<string, { hash: string; data: unknown }>;
}

export const NOTHING: Catalog = { index: null, files: {} };

/** Which dates of the catalog are stored, and whether the user's own are there instead */
export interface Sources {
  dates: { path: string; hash: string } | null;
  datesManual: boolean;
}

export const NO_DATES: Sources = { dates: null, datesManual: false };

function isInstant(text: string) {
  const [, day] =
    /^(.{10})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?Z$/.exec(text) ?? [];
  return day !== undefined && isDay(day);
}

/** [format] An entry of the index */
export const CatalogFileSchema: v.GenericSchema<unknown, CatalogFile> = record({
  path: filledText,
  kind: v.picklist(FILE_KINDS),
  hash: filledText,
  modified: v.optional(v.pipe(v.string(), v.check(isInstant))),
});

/** [format] The index as it is stored: one wrong entry, and it is none. */
export const CatalogSchema: v.GenericSchema<unknown, Catalog> = record({
  index: v.optional(
    v.nullable(
      record({
        version: v.literal(1),
        generated: v.optional(v.string()),
        files: v.optional(v.array(CatalogFileSchema), () => []),
      }),
    ),
    null,
  ),
  files: v.optional(
    v.pipe(
      v.custom<object>((value) => !Array.isArray(value)),
      v.record(v.string(), record({ hash: v.string(), data: v.unknown() })),
    ),
    () => ({}),
  ),
});

/** [format] */
export const SourcesSchema: v.GenericSchema<unknown, Sources> = record({
  dates: v.optional(
    v.nullable(record({ path: filledText, hash: filledText })),
    null,
  ),
  datesManual: v.optional(v.boolean(), false),
});

const CATALOG_MODES = ["auto", "freeze", "ignore"] as const;
export type CatalogMode = (typeof CATALOG_MODES)[number];

/** [format] */
export const CatalogModeSchema = v.picklist(CATALOG_MODES);

/** [format] Read more loosely than one is typed, or a device would change its catalog unasked */
export const CatalogAddressSchema = address;
