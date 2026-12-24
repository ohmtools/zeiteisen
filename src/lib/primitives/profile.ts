import * as z from "zod/mini";
import type { Catalog } from "./catalog";
import { nameFromFile, normalizeName, sameName, uniqueName, uniqueNames } from "./name";
import { findSubjects } from "./subject";
import {
  getSharedTimetable,
  loadSource,
  parseSharedTimetable,
  setSubjectsEnabled,
  timetableFromJSON,
  timetableJSONSchema,
  withEditedSubjects,
  type SharedTimetable,
  type Timetable,
  type TimetableJSON,
  type TimetableName,
  type TimetableSource,
  type TimetableSubjectExtra,
} from "./timetable";
import type { Subjects } from "./subject";

export type Profiles = Profile[];

export type ProfileName = string;

export type Profile = {
  name: ProfileName;
  locked: boolean;
  timetables: Timetable[];
};

export function profileByName(
  profiles: readonly Profile[],
  name: ProfileName,
): Profile | undefined {
  return profiles.find((profile) => profile.name === name);
}

export function nameTaken(profiles: readonly Profile[], name: string, except?: string): boolean {
  return profiles.some((profile) => sameName(profile.name, name) && profile.name !== except);
}

export function timetableByName(
  profile: Profile | undefined,
  name: TimetableName,
): Timetable | undefined {
  return profile?.timetables.find((timetable) => timetable.name === name);
}

export function duplicateProfile(profile: Profile, name: ProfileName): Profile {
  return { ...profile, name, locked: false };
}

export function duplicateName(profiles: readonly Profile[], profile: Profile): ProfileName {
  return uniqueName(
    profiles.map((one) => one.name),
    profile.name,
  );
}

export function addTimetables(profile: Profile, sources: readonly TimetableSource[]): Profile {
  if (sources.length === 0) return profile;
  const names = uniqueNames(
    profile.timetables.map((held) => held.name),
    sources.map((source) => source.name),
  );
  return {
    ...profile,
    timetables: [
      ...profile.timetables,
      ...sources.map((source, i) => ({ ...source, name: names[i], rejected: [] })),
    ],
  };
}

export function removeTimetable(profile: Profile, name: TimetableName): Profile {
  if (!timetableByName(profile, name)) return profile;
  return { ...profile, timetables: profile.timetables.filter((one) => one.name !== name) };
}

export function renameTimetable(profile: Profile, from: TimetableName, to: string): Profile {
  const name = normalizeName(to);
  const held = timetableByName(profile, from);
  const taken = profile.timetables.some((other) => other !== held && sameName(other.name, name));
  if (!held || !name || name === from || taken) return profile;
  return replaceTimetable(profile, from, { ...held, name });
}

export function replaceTimetable(profile: Profile, name: TimetableName, next: Timetable): Profile {
  const held = timetableByName(profile, name);
  if (!held || held === next) return profile;
  return {
    ...profile,
    timetables: profile.timetables.map((one) => (one === held ? next : one)),
  };
}

export function setEnabled(
  profile: Profile,
  name: TimetableName,
  indexes: readonly number[],
  enabled: boolean,
): Profile {
  const held = timetableByName(profile, name);
  if (!held || indexes.length === 0) return profile;
  return replaceTimetable(profile, name, setSubjectsEnabled(held, indexes, enabled));
}

export function editSubjects(
  profile: Profile,
  name: TimetableName,
  subjects: Subjects<TimetableSubjectExtra>,
): Profile {
  const held = timetableByName(profile, name);
  if (!held) return profile;
  return replaceTimetable(profile, name, withEditedSubjects(held, subjects));
}

export function timetablesOutsideCatalog(profile: Profile, catalog: Catalog): Timetable[] {
  return profile.timetables.filter(
    (timetable) => catalog.sources(timetable.subjects.hash()).length === 0,
  );
}

export function getSharedTimetables(profile: Profile): SharedTimetable[] {
  return profile.timetables.map(getSharedTimetable);
}

function fingerprint(shared: readonly SharedTimetable[]): string {
  return JSON.stringify(shared.map((one) => `${one.hash}:${one.subjects ?? "all"}`).sort());
}

export function isKnownSharedProfile(
  shared: readonly SharedTimetable[],
  profiles: readonly Profile[],
): boolean {
  const wanted = fingerprint(shared);
  return profiles.some((profile) => fingerprint(getSharedTimetables(profile)) === wanted);
}

export type ResolvedProfile = {
  profile: Profile;
  unresolved: SharedTimetable[];
};

export async function resolveSharedProfile(
  shared: SharedTimetable[],
  name: string,
  profiles: readonly Profile[],
  catalog?: Catalog,
): Promise<ResolvedProfile> {
  const loaded: Timetable[] = [];
  const unresolved: SharedTimetable[] = [];

  for (const t of shared) {
    // It takes the name of its first source, a copy on the device before the catalog. No other is
    // tried.
    const [first] = findSubjects(t.hash, profiles, catalog);
    const base = first ? await loadSource(first) : null;
    if (!base) {
      unresolved.push(t);
      continue;
    }

    try {
      loaded.push(parseSharedTimetable(t, base));
    } catch {
      unresolved.push(t);
    }
  }

  const names = uniqueNames(
    [],
    loaded.map((timetable) => timetable.name),
  );
  return {
    profile: {
      name: name,
      locked: false,
      timetables: loaded.map((timetable, i) => ({ ...timetable, name: names[i] })),
    },
    unresolved,
  };
}

export type ProfileFile = Omit<TimetableJSON, "rejected">[];

export function getProfileFile(profile: Profile): ProfileFile {
  return profile.timetables.map((timetable) => ({
    name: timetable.name,
    origin: timetable.origin,
    subjects: timetable.subjects.toJSON(),
  }));
}

export function parseProfileFile(
  json: unknown,
  fileName: string,
  profiles: readonly Profile[],
): Profile | null {
  const parsed = profileFileSchema.safeParse(json);
  const wanted = nameFromFile(fileName);
  if (!parsed.success || !wanted) return null;

  const names = uniqueNames(
    [],
    parsed.data.map((timetable) => timetable.name),
  );
  return {
    name: uniqueName(
      profiles.map((profile) => profile.name),
      wanted,
    ),
    locked: false,
    timetables: parsed.data.map((timetable, i) =>
      timetableFromJSON({ ...timetable, name: names[i], rejected: [] }),
    ),
  };
}

export const profileFileSchema = z.array(z.omit(timetableJSONSchema, { rejected: true }));
