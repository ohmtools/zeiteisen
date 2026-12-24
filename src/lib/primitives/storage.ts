import * as z from "zod/mini";
import {
  catalogCacheSchema,
  catalogModeSchema,
  catalogSourcesSchema,
  emptyCatalogCache,
  emptySources,
  type CatalogCache,
  type CatalogMode,
  type CatalogSources,
} from "./catalog";
import type { Degree, Locations, SemesterDates } from "./meta";
import type { Profile, ProfileName } from "./profile";
import { degreeSchema, locationsSchema, semesterDatesSchema } from "./meta";
import { nameProblem, sameName } from "./name";
import type { DegreeProgram } from "./subject";
import { timetableFromJSON, timetableJSONSchema, type Timetable } from "./timetable";

export const PROFILES_KEY = "tt.profiles.v1";
export const ACTIVE_KEY = "tt.active.v1";
export const DATES_KEY = "tt.dates.v1";
export const LOCATIONS_KEY = "tt.locations.v1";
export const DEGREES_KEY = "tt.degrees.v1";
export const CATALOG_KEY = "tt.catalog.v1";
export const SOURCES_KEY = "tt.sources.v1";
export const CATALOG_MODE_KEY = "tt.catalogmode.v1";
export const CATALOG_URL_KEY = "tt.catalogurl.v1";
export const NOTES_KEY = "tt.notes.v1";
// Retired: dropped on start (@/lib/retired) and listed in "Delete data…".
export const NOTES_STRIP_KEY = "tt.notesstrip.v1";

export type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

function defaultStore(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readJson(key: string, store: KeyValueStore | null): unknown {
  try {
    const raw = store?.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

function writeJson(key: string, value: unknown, store: KeyValueStore | null): boolean {
  try {
    if (!store) return false;
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function read<T>(
  key: string,
  schema: z.ZodMiniType<T>,
  fallback: T,
  store: KeyValueStore | null,
): T {
  const parsed = schema.safeParse(readJson(key, store));
  return parsed.success ? parsed.data : fallback;
}

const storedProfileSchema = z.object({
  name: z.string().check(z.minLength(1)),
  locked: z._default(z.boolean(), false),
  timetables: z._default(z.array(timetableJSONSchema), []),
});

type StoredProfile = z.infer<typeof storedProfileSchema>;

function toStored(profile: Profile): StoredProfile {
  return {
    name: profile.name,
    locked: profile.locked,
    timetables: profile.timetables.map((timetable) => ({
      name: timetable.name,
      origin: timetable.origin,
      rejected: timetable.rejected,
      subjects: timetable.subjects.toJSON(),
    })),
  };
}

function fromStored(stored: StoredProfile): Profile {
  const timetables: Timetable[] = [];
  for (const timetable of stored.timetables) {
    if (timetables.some((held) => sameName(held.name, timetable.name))) continue;
    timetables.push(timetableFromJSON(timetable));
  }
  return { name: stored.name, locked: stored.locked, timetables };
}

export function loadProfiles(store = defaultStore()): Profile[] {
  const raw = readJson(PROFILES_KEY, store);
  if (!Array.isArray(raw)) return [];
  const profiles: Profile[] = [];
  for (const item of raw) {
    const parsed = storedProfileSchema.safeParse(item);
    if (!parsed.success) continue;
    if (profiles.some((profile) => sameName(profile.name, parsed.data.name))) continue;
    profiles.push(fromStored(parsed.data));
  }
  return profiles;
}

export function saveProfiles(profiles: readonly Profile[], store = defaultStore()): boolean {
  return writeJson(PROFILES_KEY, profiles.map(toStored), store);
}

export function loadActive(store = defaultStore()): ProfileName | null {
  return read(ACTIVE_KEY, z.nullable(z.string().check(z.minLength(1))), null, store);
}

export function saveActive(name: ProfileName, store = defaultStore()): boolean {
  return writeJson(ACTIVE_KEY, name, store);
}

export function loadDates(store = defaultStore()): SemesterDates | null {
  return read(DATES_KEY, z.nullable(semesterDatesSchema), null, store);
}

export function saveDates(dates: SemesterDates | null, store = defaultStore()): boolean {
  return writeJson(DATES_KEY, dates, store);
}

export function loadOwnLocations(store = defaultStore()): Locations | null {
  return read(LOCATIONS_KEY, z.nullable(locationsSchema), null, store);
}

export function saveOwnLocations(locations: Locations | null, store = defaultStore()): boolean {
  return writeJson(LOCATIONS_KEY, locations, store);
}

export type OwnDegreeFile = { name: DegreeProgram; data: Degree };

const ownDegreesSchema: z.ZodMiniType<OwnDegreeFile[]> = z
  .array(
    z.object({
      name: z.string().check(
        z.refine((name) => nameProblem(name) === null, {
          message: "a valid file name without extension",
        }),
      ),
      data: degreeSchema,
    }),
  )
  .check(
    z.refine((files) => new Set(files.map((file) => file.name)).size === files.length, {
      message: "names are unique",
    }),
  );

export function loadOwnDegrees(store = defaultStore()): OwnDegreeFile[] {
  return read(DEGREES_KEY, ownDegreesSchema, [], store);
}

export function saveOwnDegrees(files: readonly OwnDegreeFile[], store = defaultStore()): boolean {
  return writeJson(DEGREES_KEY, files, store);
}

export function loadCatalogCache(store = defaultStore()): CatalogCache {
  return read(CATALOG_KEY, catalogCacheSchema, emptyCatalogCache, store);
}

export function saveCatalogCache(cache: CatalogCache, store = defaultStore()): boolean {
  return writeJson(CATALOG_KEY, cache, store);
}

export function loadSources(store = defaultStore()): CatalogSources {
  return read(SOURCES_KEY, catalogSourcesSchema, emptySources, store);
}

export function saveSources(sources: CatalogSources, store = defaultStore()): boolean {
  return writeJson(SOURCES_KEY, sources, store);
}

export function loadCatalogMode(store = defaultStore()): CatalogMode {
  return read(CATALOG_MODE_KEY, catalogModeSchema, "auto", store);
}

export function saveCatalogMode(mode: CatalogMode, store = defaultStore()): boolean {
  return writeJson(CATALOG_MODE_KEY, mode, store);
}

const catalogUrlSchema = z.nullable(z.url({ protocol: /^https?$/ }));

export function loadCatalogUrl(store = defaultStore()): string | null {
  return read(CATALOG_URL_KEY, catalogUrlSchema, null, store);
}

export function saveCatalogUrl(url: string | null, store = defaultStore()): boolean {
  return writeJson(CATALOG_URL_KEY, url, store);
}

// What the app lets the user type (user decision), reading never checks it.
export const MAX_NOTES_LENGTH = 1_000_000;

export function loadNotes(store = defaultStore()): string {
  return read(NOTES_KEY, z.string(), "", store);
}

export function saveNotes(notes: string, store = defaultStore()): boolean {
  return writeJson(NOTES_KEY, notes, store);
}

export const IOS_HINT_KEY = "tt.ioshint.v1";

export function loadIosHintShown(store = defaultStore()): boolean {
  try {
    return store?.getItem(IOS_HINT_KEY) === "shown";
  } catch {
    return false;
  }
}

export function saveIosHintShown(store = defaultStore()): boolean {
  try {
    if (!store) return false;
    store.setItem(IOS_HINT_KEY, "shown");
    return true;
  } catch {
    return false;
  }
}

// Everything but the catalog cache, which the catalog hands out again, and what belongs to this
// device: panel widths, iOS hint, language.
export type Backup = {
  profiles: Profile[];
  active: ProfileName | null;
  dates: SemesterDates | null;
  locations: Locations | null;
  degrees: OwnDegreeFile[];
  sources: CatalogSources;
  catalogMode: CatalogMode;
  catalogUrl: string | null;
  notes: string;
};

export function loadBackup(store = defaultStore()): Backup {
  return {
    profiles: loadProfiles(store),
    active: loadActive(store),
    dates: loadDates(store),
    locations: loadOwnLocations(store),
    degrees: loadOwnDegrees(store),
    sources: loadSources(store),
    catalogMode: loadCatalogMode(store),
    catalogUrl: loadCatalogUrl(store),
    notes: loadNotes(store),
  };
}

export const backupFileSchema = z.object({
  v: z.literal(1),
  profiles: z.array(storedProfileSchema).check(
    z.refine(
      (profiles) =>
        profiles.every(
          (one, i) => profiles.findIndex((other) => sameName(other.name, one.name)) === i,
        ),
      {
        message: "profile names are unique",
      },
    ),
  ),
  active: z.nullable(z.string().check(z.minLength(1))),
  dates: z.nullable(semesterDatesSchema),
  locations: z._default(z.nullable(locationsSchema), null),
  degrees: z._default(ownDegreesSchema, []),
  sources: catalogSourcesSchema,
  catalogMode: z._default(catalogModeSchema, "auto"),
  catalogUrl: z._default(catalogUrlSchema, null),
  notes: z._default(z.string(), ""),
});

export type BackupFile = z.infer<typeof backupFileSchema>;

export function getBackupFile(backup: Backup): BackupFile {
  return {
    v: 1,
    profiles: backup.profiles.map(toStored),
    active: backup.active,
    dates: backup.dates,
    locations: backup.locations,
    degrees: backup.degrees,
    sources: backup.sources,
    catalogMode: backup.catalogMode,
    catalogUrl: backup.catalogUrl,
    notes: backup.notes,
  };
}

export function parseBackupFile(json: unknown): Backup | null {
  const parsed = backupFileSchema.safeParse(json);
  if (!parsed.success) return null;
  const profiles = parsed.data.profiles.map(fromStored);
  const repeated = profiles.some(
    (profile, i) => profile.timetables.length !== parsed.data.profiles[i].timetables.length,
  );
  if (repeated) return null;
  const { active, dates, locations, degrees, sources, catalogMode, catalogUrl, notes } =
    parsed.data;
  return {
    profiles,
    active,
    dates,
    locations,
    degrees,
    sources,
    catalogMode,
    catalogUrl,
    notes,
  };
}

export function saveBackup(backup: Backup, store = defaultStore()): boolean {
  const written = [
    saveProfiles(backup.profiles, store),
    writeJson(ACTIVE_KEY, backup.active, store),
    saveDates(backup.dates, store),
    saveOwnLocations(backup.locations, store),
    saveOwnDegrees(backup.degrees, store),
    saveSources(backup.sources, store),
    saveCatalogMode(backup.catalogMode, store),
    saveCatalogUrl(backup.catalogUrl, store),
    saveNotes(backup.notes, store),
  ];
  return written.every(Boolean);
}
