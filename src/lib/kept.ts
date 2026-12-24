import { groupName } from "@/lib/primitives/group";
import type { Profile, ProfileName } from "@/lib/primitives/profile";
import type { Subject } from "@/lib/primitives/subject";
import type { Timetable, TimetableName } from "@/lib/primitives/timetable";
import type { GroupNode } from "@/lib/primitives/tree";
import { renamedIn } from "@/lib/profileState";

// A partial group's classes, remembered while it is switched off.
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

export function groupKey({ group }: Pick<Subject, "group"> | GroupNode): string {
  return group ? groupName(group) : "";
}
