import { groupName } from "@/lib/primitives/group";
import { sameSubject, type Subject, type Subjects } from "@/lib/primitives/subject";
import type { Profile, ProfileName } from "@/lib/primitives/profile";
import type { TimetableName, TimetableSubjectExtra } from "@/lib/primitives/timetable";
import { stateOf, type CategoryNode, type GroupNode } from "@/lib/primitives/tree";
import { renamedIn } from "@/lib/profileState";

export type Kept = readonly { index: number; subject: Subject }[];

export const keptPrefix = (profile: ProfileName, timetable?: TimetableName) =>
  timetable === undefined ? `${profile}\n` : `${profile}\n${timetable}\n`;

export function keptRenamed(
  kept: ReadonlyMap<string, Kept>,
  from: string,
  to: string,
): ReadonlyMap<string, Kept> {
  return new Map(
    [...kept].map(([key, value]) => [
      key.startsWith(from) ? to + key.slice(from.length) : key,
      value,
    ]),
  );
}

export function keptFollowed(
  kept: ReadonlyMap<string, Kept>,
  before: readonly Profile[],
  after: readonly Profile[],
): ReadonlyMap<string, Kept> {
  const profile = renamedIn(before, after);
  let next = profile
    ? keptRenamed(kept, keptPrefix(profile.from.name), keptPrefix(profile.to.name))
    : kept;
  for (const now of after) {
    const was = now === profile?.to ? profile.from : before.find((one) => one.name === now.name);
    const timetable = was && renamedIn(was.timetables, now.timetables);
    if (!timetable) continue;
    const prefix = (name: TimetableName) => keptPrefix(now.name, name);
    next = keptRenamed(next, prefix(timetable.from.name), prefix(timetable.to.name));
  }
  return next;
}

export type Toggle = {
  indexes: number[];
  enabled: boolean;
  kept: Map<string, Kept | null>;
};

export function groupKey(group: GroupNode): string {
  return group.group ? groupName(group.group) : "";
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
