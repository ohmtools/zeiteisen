import * as v from "valibot";

import { filledText, parsed, read } from "./model/checks";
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
export const json = <T>(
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

export const NOTES = json("tt.notes.v1", v.string(), "");

/** `state/stored.ts` tells its copies from what a reload would lose. */
export const CATALOG_KEY = "tt.catalog.v1";

/** The design reads and writes these. */
export const LANGUAGE_KEY = "PARAGLIDE_LOCALE";
export const GROUPS_WIDTH_KEY = "tt.width.groups.v1";
export const NOTES_WIDTH_KEY = "tt.width.notes.v1";

/** Out of use. An old tab may have written it again: removed at every start */
export const RETIRED_KEY = "tt.notesstrip.v1";
