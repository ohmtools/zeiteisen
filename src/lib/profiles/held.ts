import { forgetting, remembering } from "~/lib/groups/memory";
import type { Profile, Timetable } from "~/lib/model/profile";
import { followList, renameList } from "~/lib/put-back";

/** What a tab works with */
export interface Held {
  /** At least one */
  profiles: Profile[];
  /** The name of the one that is open here; another tab may have another one open. */
  open: string;
}

/** What something done makes of it. `undefined`: it cannot be done. */
export type Step = (now: Held) => Held | undefined;

/** The same for one profile. Who returns the same one changes nothing. */
export type Change = (profile: Profile) => Profile;

export const emptyProfile = (name: string): Profile => ({
  name,
  isLocked: false,
  timetables: [],
});

export const openIn = (profiles: Profile[], open: string | null) =>
  profiles.find(({ name }) => name === open) ?? profiles[0];

/** What `lib/put-back.ts` calls the lists */
export const PROFILES = "profiles";
export const timetablesOf = (profile: string) => `timetables of ${profile}`;

type Entries = Timetable["entries"];

/** With other classes in its timetables, or others of them switched on */
export function withEntries(
  profile: Profile,
  next: (timetable: Timetable) => Entries,
): Profile {
  return {
    ...profile,
    timetables: profile.timetables.map((timetable) => {
      const entries = next(timetable);
      return entries === timetable.entries
        ? timetable
        : { ...timetable, entries };
    }),
  };
}

/** What each was before, also where exactly one has a new name */
function formerly<T extends { name: string }>(before: T[], now: T[]) {
  const newIn = (these: T[], others: T[]) =>
    these.filter((one) => !others.some(({ name }) => name === one.name));
  const gone = newIn(before, now);
  const isRenamed = gone.length === 1 && newIn(now, before).length === 1;
  return ({ name }: T): T | undefined =>
    before.find((one) => one.name === name) ??
    (isRenamed ? gone[0] : undefined);
}

/** Another tab has stored these profiles. The open one and what is remembered go along with a new name. */
export function adopted(before: Held, profiles: Profile[]): Held {
  const former = formerly(before.profiles, profiles);
  followList(PROFILES, before.profiles, profiles);
  for (const profile of profiles) {
    const { name, timetables } = former(profile) ?? profile;
    const list = timetablesOf(profile.name);
    if (name !== profile.name) renameList(timetablesOf(name), list);
    followList(list, timetables, profile.timetables);
  }
  const open =
    profiles.find((profile) => former(profile)?.name === before.open) ??
    profiles[0];
  return {
    open: open.name,
    profiles: profiles.map((profile) => {
      const timetables = formerly(
        former(profile)?.timetables ?? [],
        profile.timetables,
      );
      return withEntries(profile, (timetable) =>
        remembering(timetable.entries, timetables(timetable)?.entries ?? []),
      );
    }),
  };
}

export const chosen =
  (name: string): Step =>
  (now) =>
    now.profiles.some((one) => one.name === name)
      ? { ...now, open: name }
      : undefined;

/** One of the profiles, unless it is locked */
export const changed =
  (name: string, change: Change): Step =>
  (now) => {
    const profile = now.profiles.find((one) => one.name === name);
    if (!profile || profile.isLocked) return;
    const next = change(profile);
    if (next === profile) return;
    const kept = withEntries(next, ({ entries }) => forgetting(entries));
    return {
      ...now,
      profiles: now.profiles.map((one) => (one === profile ? kept : one)),
    };
  };

export const lockToggled =
  (name: string): Step =>
  (now) => ({
    ...now,
    profiles: now.profiles.map((one) =>
      one.name === name ? { ...one, isLocked: !one.isLocked } : one,
    ),
  });
