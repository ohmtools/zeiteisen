import { withoutMemory } from "~/lib/groups/memory";
import { sameName } from "~/lib/model/names";
import { allNumbered } from "~/lib/model/naming";
import type { Profile, Timetable } from "~/lib/model/profile";
import { followList, putBack, renameList } from "~/lib/put-back";
import {
  type Change,
  emptyProfile,
  type Held,
  openIn,
  PROFILES,
  type Step,
  timetablesOf,
} from "./held";
import { timetableIn, withTimetable } from "./timetables";

const isFree = (name: string, among: { name: string }[]) =>
  !among.some((one) => sameName(one.name, name));

/** The last in the list, and open */
export const created =
  (profile: Profile): Step =>
  ({ profiles }) =>
    isFree(profile.name, profiles)
      ? { profiles: [...profiles, profile], open: profile.name }
      : undefined;

/** Everything but the lock and what is remembered of the groups */
export const copied =
  (name: string, copy: string): Step =>
  (now) => {
    const profile = now.profiles.find((one) => one.name === name);
    if (!profile) return;
    const timetables = profile.timetables.map((timetable) => ({
      ...timetable,
      entries: withoutMemory(timetable.entries),
    }));
    return created({ name: copy, isLocked: false, timetables })(now);
  };

export const renamed =
  (from: string, to: string): Step =>
  ({ profiles, open }) => {
    const profile = profiles.find(({ name }) => name === from);
    const others = profiles.filter((one) => one !== profile);
    if (!profile || profile.isLocked || !isFree(to, others)) return;
    if (from !== to) renameList(timetablesOf(from), timetablesOf(to));
    return {
      profiles: profiles.map((one) =>
        one === profile ? { ...profile, name: to } : one,
      ),
      open: open === from ? to : open,
    };
  };

/** Those that came for the last one deleted; who changes one makes another object of it. */
const standIns = new WeakSet<Profile>();
function standIn(name: string) {
  const profile = emptyProfile(name);
  standIns.add(profile);
  return profile;
}

/** `empty`: the name of the one that stands in for the last */
export const deleted =
  (name: string, empty: string): Step =>
  ({ profiles, open }) => {
    const profile = profiles.find((one) => one.name === name);
    if (!profile || profile.isLocked) return;
    const others = profiles.filter((one) => one !== profile);
    followList(PROFILES, profiles, others);
    const left = others.length ? others : [standIn(empty)];
    return { profiles: left, open: open === name ? left[0].name : open };
  };

/** Undoes that deletion, which made `after` of `before`, in what there is now. */
export const undeleted =
  (name: string, before: Held, after: Held): Step =>
  (now) => {
    const former = before.profiles.find((one) => one.name === name)!;
    const others = now.profiles.filter((one) => !standIns.has(one));
    if (!isFree(name, others)) return;
    followList(PROFILES, now.profiles, others);
    // Whatever opened by itself in its stead is still open.
    const isStill =
      now.open === after.open && now.profiles[0].name === after.open;
    const profiles = putBack(PROFILES, others, former, before.profiles);
    const open = before.open === name && isStill ? name : now.open;
    return { profiles, open: openIn(profiles, open).name };
  };

export const timetableRenamed =
  (from: string, to: string): Change =>
  (profile) => {
    const timetable = timetableIn(profile, from);
    const others = profile.timetables.filter((one) => one !== timetable);
    if (!timetable || from === to || !isFree(to, others)) return profile;
    return withTimetable(profile, timetable, { ...timetable, name: to });
  };

export const timetableRemoved =
  (name: string): Change =>
  (profile) => {
    const timetables = profile.timetables.filter((one) => one.name !== name);
    if (timetables.length === profile.timetables.length) return profile;
    followList(timetablesOf(profile.name), profile.timetables, timetables);
    return { ...profile, timetables };
  };

/** Back to its place in the profile it was removed from, which was `before` */
export const timetableReturned =
  (name: string, before: Profile): Change =>
  (profile) => {
    const former = timetableIn(before, name);
    if (!former || !isFree(name, profile.timetables)) return profile;
    const timetables = putBack(
      timetablesOf(profile.name),
      profile.timetables,
      former,
      before.timetables,
    );
    return { ...profile, timetables };
  };

export const emptyTimetable = (name: string): Timetable => ({
  name,
  origin: { kind: "local" },
  rejected: [],
  entries: [],
});

/** At the end, with names that are free */
export const timetablesAdded =
  (added: Timetable[]): Change =>
  (profile) => {
    if (!added.length) return profile;
    const names = allNumbered(
      added.map(({ name }) => name),
      profile.timetables.map(({ name }) => name),
    );
    const named = added.map((one, i) => ({ ...one, name: names[i] }));
    return { ...profile, timetables: [...profile.timetables, ...named] };
  };
