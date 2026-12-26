import * as v from "valibot";

import {
  CATALOG as CATALOG_SCHEMA,
  CATALOG_ADDRESS,
  CATALOG_MODES,
  type Catalog,
  type CatalogMode,
  SOURCES as SOURCES_SCHEMA,
  type Sources,
} from "./model/catalog";
import { filledText } from "./model/checks";
import {
  DEGREE_PROGRAMS,
  type DegreeProgram,
  storedDegreePrograms,
} from "./model/degree-programs";
import {
  type Location,
  LOCATIONS as LOCATIONS_SCHEMA,
  storedLocations,
} from "./model/locations";
import { eachNameOnce } from "./model/names";
import { type Profile, PROFILE, storedProfile } from "./model/profile";
import { type Semester, SEMESTER } from "./model/semester";

/** [format] What stands under a key of the storage. Reading never throws: what is broken counts as missing. */
export interface Form<T> {
  key: string;
  read: (text: string | null) => T;
  write: (value: T) => string;
}

function parsed(text: string | null): unknown {
  try {
    return JSON.parse(text ?? "");
  } catch {
    return undefined;
  }
}

/** JSON that is read as a whole */
function json<T>(
  key: string,
  schema: v.GenericSchema<unknown, T>,
  missing: T,
  stored: (value: T) => unknown = (value) => value,
): Form<T> {
  return {
    key,
    read: (text) => {
      const { success, output } = v.safeParse(schema, parsed(text));
      return success ? output : missing;
    },
    write: (value) => JSON.stringify(stored(value)),
  };
}

/** One broken profile costs the others nothing. */
export const PROFILES: Form<Profile[]> = {
  key: "tt.profiles.v1",
  read: (text) => {
    const found = parsed(text);
    if (!Array.isArray(found)) return [];
    const readable = found.flatMap((profile) => {
      const { success, output } = v.safeParse(PROFILE, profile);
      return success ? [output] : [];
    });
    return eachNameOnce(readable).map((profile) => ({
      ...profile,
      timetables: eachNameOnce(profile.timetables),
    }));
  },
  write: (profiles) => JSON.stringify(profiles.map(storedProfile)),
};

/** The name of the open profile. `null`: the first one */
export const ACTIVE = json("tt.active.v1", v.nullable(filledText), null);

export const DATES = json<Semester | null>(
  "tt.dates.v1",
  v.nullable(SEMESTER),
  null,
);

/** The user's own. `null`: none */
export const LOCATIONS = json<Location[] | null>(
  "tt.locations.v1",
  v.nullable(LOCATIONS_SCHEMA),
  null,
  (locations) => locations && storedLocations(locations),
);

/** The user's own */
export const DEGREES = json<DegreeProgram[]>(
  "tt.degrees.v1",
  DEGREE_PROGRAMS,
  [],
  storedDegreePrograms,
);

export const SOURCES = json<Sources>("tt.sources.v1", SOURCES_SCHEMA, {
  dates: null,
  datesManual: false,
});

export const CATALOG_MODE = json<CatalogMode>(
  "tt.catalogmode.v1",
  v.picklist(CATALOG_MODES),
  "auto",
);

/** `null`: the app's own catalog */
export const CATALOG_URL = json<string | null>(
  "tt.catalogurl.v1",
  v.nullable(CATALOG_ADDRESS),
  null,
);

export const CATALOG = json<Catalog>("tt.catalog.v1", CATALOG_SCHEMA, {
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
