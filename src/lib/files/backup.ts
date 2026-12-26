import * as v from "valibot";

import {
  type CatalogMode,
  CatalogAddressSchema,
  CatalogModeSchema,
  type Sources,
  SourcesSchema,
} from "~/lib/model/catalog";
import { filledText, read, record } from "~/lib/model/checks";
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

/** What the storage holds once the backup is restored, by key */
export const textsOf = (backup: Backup): Record<string, string> =>
  Object.fromEntries(
    NAMES.map((name) => [FORMS[name].key, writtenPart(backup, name)]),
  );

/** [format] The text of the file */
export const writtenBackup = (backup: Backup) =>
  JSON.stringify(
    {
      v: 1,
      ...Object.fromEntries(
        NAMES.map((name) => [name, JSON.parse(writtenPart(backup, name))]),
      ),
    },
    null,
    2,
  );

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
