import * as v from "valibot";

import {
  type CatalogMode,
  CatalogAddressSchema,
  CatalogModeSchema,
  type Sources,
  SourcesSchema,
} from "~/lib/model/catalog";
import { filledText, parsed, read, record } from "~/lib/model/checks";
import {
  type DegreeProgram,
  DegreeProgramsSchema,
} from "~/lib/model/degree-programs";
import { type Location, LocationsSchema } from "~/lib/model/locations";
import { eachNameOnce } from "~/lib/model/names";
import { type Profile, ProfileSchema } from "~/lib/model/profile";
import { type Semester, SemesterSchema } from "~/lib/model/semester";
import * as storage from "~/lib/storage";
import { jsonIn } from "./reading";

/** Everything of the user's */
export interface Backup {
  profiles: Profile[];
  /** The name of the open profile */
  active: string | null;
  dates: Semester | null;
  locations: Location[] | null;
  degrees: DegreeProgram[];
  sources: Sources;
  catalogMode: CatalogMode;
  catalogUrl: string | null;
  notes: string;
}

/** [format] In the order of the file */
const FORMS: { [Name in keyof Backup]: storage.Form<Backup[Name]> } = {
  profiles: storage.PROFILES,
  active: storage.ACTIVE,
  dates: storage.DATES,
  locations: storage.LOCATIONS,
  degrees: storage.DEGREES,
  sources: storage.SOURCES,
  catalogMode: storage.CATALOG_MODE,
  catalogUrl: storage.CATALOG_URL,
  notes: storage.NOTES,
};
const NAMES = Object.keys(FORMS) as (keyof Backup)[];

const writtenPart = <Name extends keyof Backup>(backup: Backup, name: Name) =>
  FORMS[name].write(backup[name]);

/** The text under a key of the storage. `null`: nothing is there. */
type TextOf = (key: string) => string | null;

const partIn = <Name extends keyof Backup>(textOf: TextOf, name: Name) =>
  FORMS[name].read(textOf(FORMS[name].key));

/** What the app reads in the storage */
export const backupIn = (textOf: TextOf): Backup => ({
  profiles: partIn(textOf, "profiles"),
  active: partIn(textOf, "active"),
  dates: partIn(textOf, "dates"),
  locations: partIn(textOf, "locations"),
  degrees: partIn(textOf, "degrees"),
  sources: partIn(textOf, "sources"),
  catalogMode: partIn(textOf, "catalogMode"),
  catalogUrl: partIn(textOf, "catalogUrl"),
  notes: partIn(textOf, "notes"),
});

/** What the storage holds once the backup is restored, by key */
export const textsOf = (backup: Backup): Record<string, string> =>
  Object.fromEntries(
    NAMES.map((name) => [FORMS[name].key, writtenPart(backup, name)]),
  );

/** [format] The text of the file */
const written = (valueOf: (name: keyof Backup) => unknown) =>
  JSON.stringify(
    { v: 1, ...Object.fromEntries(NAMES.map((name) => [name, valueOf(name)])) },
    null,
    2,
  );

export const writtenBackup = (backup: Backup) =>
  written((name) => JSON.parse(writtenPart(backup, name)));

/** With all that lies there, also what the app cannot read: such a file saves the data, but may not be restored. */
export const rawBackup = (textOf: TextOf) => {
  const nothing = backupIn(() => null);
  return written((name) => {
    const text = textOf(FORMS[name].key);
    if (text === null) return JSON.parse(writtenPart(nothing, name));
    const value = parsed(text);
    return value === undefined ? text : value;
  });
};

const isEachNameOnce = (named: { name: string }[]) =>
  eachNameOnce(named).length === named.length;

const hasNamesOnce = (profiles: Profile[]) =>
  isEachNameOnce(profiles) &&
  profiles.every(({ timetables }) => isEachNameOnce(timetables));

/** [format] Stricter than the storage: a restore replaces everything, so nothing may get lost unseen. */
const BackupSchema: v.GenericSchema<unknown, Backup> = v.pipe(
  record({
    v: v.literal(1),
    profiles: v.pipe(v.array(ProfileSchema), v.check(hasNamesOnce)),
    active: v.nullable(filledText),
    dates: v.nullable(SemesterSchema),
    locations: v.optional(v.nullable(LocationsSchema), null),
    degrees: v.optional(DegreeProgramsSchema, () => []),
    sources: SourcesSchema,
    catalogMode: v.optional(CatalogModeSchema, "auto"),
    catalogUrl: v.optional(v.nullable(CatalogAddressSchema), null),
    notes: v.optional(v.string(), ""),
  }),
  v.transform(({ v: _, ...backup }) => backup),
);

/** `undefined`: it is no whole backup. */
export const readBackup = (text: string): Backup | undefined =>
  read(BackupSchema, jsonIn(text));
