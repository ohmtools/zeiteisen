import { withoutMemory } from "~/lib/groups/memory";
import { sameName } from "~/lib/model/names";
import { allNumbered } from "~/lib/model/naming";
import type { Profile, Timetable } from "~/lib/model/profile";
import { emptyProfile, type Held, type Step } from "./held";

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
    return {
      profiles: profiles.map((one) =>
        one === profile ? { ...profile, name: to } : one,
      ),
      open: open === from ? to : open,
    };
  };

/** `empty`: the name of the one that stands in for the last */
export const deleted =
  (name: string, empty: string): Step =>
  ({ profiles, open }) => {
    const profile = profiles.find((one) => one.name === name);
    if (!profile || profile.isLocked) return;
    const others = profiles.filter((one) => one !== profile);
    const left = others.length ? others : [emptyProfile(empty)];
    return { profiles: left, open: open === name ? left[0].name : open };
  };

/** Undoes that deletion, which made `after` of `before`, in what there is now. */
export const undeleted =
  (name: string, before: Held, after: Held): Step =>
  (now) => {
    const place = before.profiles.findIndex((one) => one.name === name);
    const standIn = before.profiles.length === 1 ? after.profiles[0] : null;
    const others = now.profiles.filter((one) => one !== standIn);
    if (!isFree(name, others)) return;
    // Whatever opened by itself in its stead is still open.
    const isStill =
      now.open === after.open && now.profiles[0].name === after.open;
    return {
      profiles: others.toSpliced(place, 0, before.profiles[place]),
      open: before.open === name && isStill ? name : now.open,
    };
  };

// What changes in a profile, for `changed`: the same profile says that it cannot be done.

type Change = (profile: Profile) => Profile;

export const timetableRenamed =
  (from: string, to: string): Change =>
  (profile) => {
    const timetable = profile.timetables.find(({ name }) => name === from);
    const others = profile.timetables.filter((one) => one !== timetable);
    if (!timetable || from === to || !isFree(to, others)) return profile;
    return {
      ...profile,
      timetables: profile.timetables.map((one) =>
        one === timetable ? { ...timetable, name: to } : one,
      ),
    };
  };

export const timetableRemoved =
  (name: string): Change =>
  (profile) => {
    const timetables = profile.timetables.filter((one) => one.name !== name);
    return timetables.length < profile.timetables.length
      ? { ...profile, timetables }
      : profile;
  };

/** Back to its place in the profile it was removed from, which was `before` */
export const timetableReturned =
  (name: string, before: Profile): Change =>
  (profile) => {
    const place = before.timetables.findIndex((one) => one.name === name);
    if (!isFree(name, profile.timetables)) return profile;
    const returned = before.timetables[place];
    return {
      ...profile,
      timetables: profile.timetables.toSpliced(place, 0, returned),
    };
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
