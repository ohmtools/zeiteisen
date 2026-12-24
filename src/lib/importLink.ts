import type { Catalog } from "@/lib/primitives/catalog";
import { cleanName, uniqueName } from "@/lib/primitives/name";
import { parseProfileFile, type Profile } from "@/lib/primitives/profile";
import { findSubjects, type SubjectsSource } from "@/lib/primitives/subject";
import type { SharedTimetable, TimetableSource } from "@/lib/primitives/timetable";

// A link names its timetables by their content alone: it is looked up in the profiles
// and in what was uploaded for it.
export function holdersOf(
  profiles: readonly Profile[],
  uploaded: readonly TimetableSource[],
): Profile[] {
  const timetables = uploaded.map((source) => ({ ...source, rejected: [] }));
  return [...profiles, { name: "", locked: false, timetables }];
}

export type Found = { source: SubjectsSource; local: boolean } | null;

export function findShared(
  shared: readonly SharedTimetable[],
  holders: readonly Profile[],
  catalog: Catalog,
): Found[] {
  return shared.map(({ hash }) => {
    const [source] = findSubjects(hash, holders, catalog);
    if (!source) return null;
    const local = holders.some((holder) =>
      holder.timetables.some((timetable) => timetable.subjects.hash() === hash),
    );
    return { source, local };
  });
}

export function notInLink(
  uploaded: readonly TimetableSource[],
  shared: readonly SharedTimetable[],
): TimetableSource[] {
  return uploaded.filter(({ subjects }) => {
    const hash = subjects.hash();
    return !shared.some((one) => one.hash === hash);
  });
}

// `null`: no profile, or no name for it.
export function profileOfFile(
  json: unknown,
  fileName: string,
  profiles: readonly Profile[],
): Profile | null {
  const profile = parseProfileFile(json, fileName, profiles);
  // Trimmed before it is made unique: "Plan A .profile" must not land on a
  // taken "Plan A".
  const wanted = profile && cleanName(profile.name.trim(), "");
  if (!profile || !wanted) return null;
  const name = uniqueName(
    profiles.map((one) => one.name),
    wanted,
  );
  return { ...profile, name };
}
