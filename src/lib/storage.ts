import * as v from "valibot";

import {
  type Catalog,
  CatalogAddressSchema,
  type CatalogMode,
  CatalogModeSchema,
  CatalogSchema,
  type Sources,
  SourcesSchema,
} from "./model/catalog";
import { filledText, parsed, read } from "./model/checks";
import {
  type DegreeProgram,
  DegreeProgramsSchema,
  storedDegreePrograms,
} from "./model/degree-programs";
import {
  type Location,
  LocationsSchema,
  storedLocations,
} from "./model/locations";
import { eachNameOnce } from "./model/names";
import { type Profile, ProfileSchema, storedProfile } from "./model/profile";
import { type Semester, SemesterSchema } from "./model/semester";

/** [format] What stands under a key of the storage. Reading never throws: what is broken counts as missing. */
export interface Form<T> {
  key: string;
  read: (text: string | null) => T;
  write: (value: T) => string;
}

/** JSON that is read as a whole */
const json = <T>(
  key: string,
  schema: v.GenericSchema<unknown, T>,
  missing: T,
  stored: (value: T) => unknown = (value) => value,
): Form<T> => ({
  key,
  read: (text) => read(schema, parsed(text ?? "")) ?? missing,
  write: (value) => JSON.stringify(stored(value)),
});

/** A broken profile is left out alone, of two of one name the second. */
export const PROFILES: Form<Profile[]> = {
  key: "tt.profiles.v1",
  read: (text) => {
    const found = parsed(text ?? "");
    if (!Array.isArray(found)) return [];
    const readable = found.flatMap(
      (profile) => read(ProfileSchema, profile) ?? [],
    );
    return eachNameOnce(readable).map((profile) => ({
      ...profile,
      timetables: eachNameOnce(profile.timetables),
    }));
  },
  write: (profiles) => JSON.stringify(profiles.map(storedProfile)),
};

/** The name of the open profile. `null`: the first one */
export const ACTIVE = json("tt.active.v1", v.nullable(filledText), null);

/** The catalog's or the user's own: `SOURCES` says whose */
export const DATES = json<Semester | null>(
  "tt.dates.v1",
  v.nullable(SemesterSchema),
  null,
);

/** The user's own. `null`: none */
export const LOCATIONS = json<Location[] | null>(
  "tt.locations.v1",
  v.nullable(LocationsSchema),
  null,
  (locations) => locations && storedLocations(locations),
);

/** The user's own */
export const DEGREES = json<DegreeProgram[]>(
  "tt.degrees.v1",
  DegreeProgramsSchema,
  [],
  storedDegreePrograms,
);

export const SOURCES = json<Sources>("tt.sources.v1", SourcesSchema, {
  dates: null,
  datesManual: false,
});

export const CATALOG_MODE = json<CatalogMode>(
  "tt.catalogmode.v1",
  CatalogModeSchema,
  "auto",
);

/** `null`: the app's own catalog */
export const CATALOG_URL = json<string | null>(
  "tt.catalogurl.v1",
  v.nullable(CatalogAddressSchema),
  null,
);

export const CATALOG = json<Catalog>("tt.catalog.v1", CatalogSchema, {
  index: null,
  files: {},
});

export const NOTES = json("tt.notes.v1", v.string(), "");

/** Whether the hint to install was seen on iOS */
export const IOS_HINT: Form<boolean> = {
  key: "tt.ioshint.v1",
  read: (text) => text === "shown",
  write: (isSeen) => (isSeen ? "shown" : ""),
};

/** The design reads and writes these. */
export const LANGUAGE_KEY = "PARAGLIDE_LOCALE";
export const GROUPS_WIDTH_KEY = "tt.width.groups.v1";
export const NOTES_WIDTH_KEY = "tt.width.notes.v1";

/** Out of use. An old tab may have written it again: removed at every start */
export const RETIRED_KEY = "tt.notesstrip.v1";
