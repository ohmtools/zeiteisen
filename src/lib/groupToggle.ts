import { groupName } from "@/lib/primitives/group";
import { sameSubject, type Subject, type Subjects } from "@/lib/primitives/subject";
import type { Profile, ProfileName } from "@/lib/primitives/profile";
import type { Timetable, TimetableName, TimetableSubjectExtra } from "@/lib/primitives/timetable";
import { stateOf, type CategoryNode, type GroupNode } from "@/lib/primitives/tree";
import { renamedIn } from "@/lib/profileState";

export type Kept = readonly { index: number; subject: Subject }[];

export const keptPrefix = (profile: ProfileName, timetable?: TimetableName) =>
  timetable === undefined ? `${profile}\n` : `${profile}\n${timetable}\n`;

type Picks = ReadonlyMap<string, Kept>;

// What a removed profile or timetable remembered: its "Undo" brings the very same object back.
const removed = new WeakMap<Profile | Timetable, Picks>();

function followed<T extends Profile | Timetable>(
  kept: Picks,
  before: readonly T[],
  after: readonly T[],
  prefixOf: (one: T) => string,
): Picks {
  const next = new Map(kept);
  for (const one of before) {
    if (after.some((other) => other.name === one.name)) continue;
    const prefix = prefixOf(one);
    const own = [...next].filter(([key]) => key.startsWith(prefix));
    removed.set(one, new Map(own.map(([key, value]) => [key.slice(prefix.length), value])));
    for (const [key] of own) next.delete(key);
  }
  const renamed = renamedIn(before, after);
  for (const one of after) {
    if (before.some((other) => other.name === one.name)) continue;
    const own = removed.get(one) ?? (renamed && removed.get(renamed.from));
    for (const [key, value] of own ?? []) next.set(prefixOf(one) + key, value);
  }
  return next;
}

export function keptFollowed(
  kept: Picks,
  before: readonly Profile[],
  after: readonly Profile[],
): Picks {
  let next = followed(kept, before, after, (one) => keptPrefix(one.name));
  const renamed = renamedIn(before, after);
  for (const now of after) {
    const was = now === renamed?.to ? renamed.from : before.find((one) => one.name === now.name);
    if (!was) continue;
    next = followed(next, was.timetables, now.timetables, (one) => keptPrefix(now.name, one.name));
  }
  return new Map([...next].filter(([key]) => stillOff(after, key)));
}

function stillOff(profiles: readonly Profile[], key: string): boolean {
  const [profileName, timetableName, group] = key.split("\n");
  const timetable = profiles
    .find((one) => one.name === profileName)
    ?.timetables.find((one) => one.name === timetableName);
  return (
    timetable !== undefined &&
    !timetable.subjects.some((subject, { enabled }) => enabled && groupKey(subject) === group)
  );
}

export type Toggle = {
  indexes: number[];
  enabled: boolean;
  kept: Map<string, Kept | null>;
};

export function groupKey({ group }: Pick<Subject, "group"> | GroupNode): string {
  return group ? groupName(group) : "";
}

type Items = Subjects<TimetableSubjectExtra>;

function keptOf(subjects: Items, indexes: readonly number[]): Kept | null {
  if (stateOf(subjects, indexes) !== "partial") return null;
  return indexes
    .filter((i) => subjects.getExtra(i).enabled)
    .map((index) => ({ index, subject: subjects.getSubject(index) }));
}

function restored(subjects: Items, group: GroupNode, kept: Kept | undefined): number[] {
  const still = (kept ?? [])
    .filter(
      ({ index, subject }) =>
        group.indexes.includes(index) && sameSubject(subjects.getSubject(index), subject),
    )
    .map(({ index }) => index);
  return still.length > 0 ? still : group.indexes;
}

// An on/off switch that keeps the manual pick (user decision): off remembers a
// partial group's classes, on brings them back.
export function toggleGroup(subjects: Items, group: GroupNode, kept: Kept | undefined): Toggle {
  if (stateOf(subjects, group.indexes) === "none") {
    return {
      indexes: restored(subjects, group, kept),
      enabled: true,
      kept: new Map([[groupKey(group), null]]),
    };
  }
  return {
    indexes: group.indexes,
    enabled: false,
    kept: new Map([[groupKey(group), keptOf(subjects, group.indexes)]]),
  };
}

export function usedGroups(category: CategoryNode): GroupNode[] {
  return category.groups.filter((group) => group.indexes.length > 0);
}

export function categoryState(subjects: Items, category: CategoryNode): "all" | "some" | "none" {
  const on = usedGroups(category).map((group) => stateOf(subjects, group.indexes) !== "none");
  if (on.every(Boolean)) return "all";
  return on.some(Boolean) ? "some" : "none";
}

export function toggleCategory(
  subjects: Items,
  category: CategoryNode,
  kept: ReadonlyMap<string, Kept>,
): Toggle {
  const groups = usedGroups(category);
  if (categoryState(subjects, category) === "all") {
    return {
      indexes: groups.flatMap((group) => group.indexes),
      enabled: false,
      kept: new Map(groups.map((group) => [groupKey(group), keptOf(subjects, group.indexes)])),
    };
  }
  const off = groups.filter((group) => stateOf(subjects, group.indexes) === "none");
  return {
    indexes: off.flatMap((group) => restored(subjects, group, kept.get(groupKey(group)))),
    enabled: true,
    kept: new Map(off.map((group) => [groupKey(group), null])),
  };
}
