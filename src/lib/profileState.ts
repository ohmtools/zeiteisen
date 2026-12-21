import { m } from "@/i18n";
import { nameTaken, profileByName, type Profile, type ProfileName } from "@/lib/primitives/profile";
import { normalizeName, sameName, uniqueName } from "@/lib/primitives/name";
import { sameSubject, type Subjects } from "@/lib/primitives/subject";
import type { Timetable, TimetableSubjectExtra } from "@/lib/primitives/timetable";

// The state `useProfiles` holds, and how it moves. `active` is the active
// profile's name: names are unique on the device, so the name is the address.
// The app always has an active profile.
export type ProfilesState = { profiles: Profile[]; active: ProfileName };

// A fresh, empty default profile ("Profile", or "Profile 2" when taken), made
// the active one.
export function withDefault(state: ProfilesState): ProfilesState {
  const profile: Profile = {
    name: uniqueName(
      state.profiles.map((one) => one.name),
      m.profile_default(),
    ),
    locked: false,
    timetables: [],
  };
  return { active: profile.name, profiles: [...state.profiles, profile] };
}

// What storage held on load (`loadProfiles` already dropped broken profiles and
// repeated names): the stored active profile while it exists, else the first.
export function initialState(profiles: Profile[], stored: ProfileName | null): ProfilesState {
  const state: ProfilesState = {
    profiles,
    active: stored && profileByName(profiles, stored) ? stored : (profiles[0]?.name ?? ""),
  };
  return profileByName(state.profiles, state.active) ? state : withDefault(state);
}

// Another tab changed the profiles: take them over. This tab keeps its own
// active profile while it exists. Gone, with exactly one new name in its place
// and the count unchanged, it was renamed there: follow it. Else the first
// profile, or a fresh default when none is left.
export function syncedState(previous: ProfilesState, profiles: Profile[]): ProfilesState {
  const next = { profiles, active: followActive(previous, profiles) };
  return profileByName(profiles, next.active) ? next : withDefault(next);
}

function followActive(previous: ProfilesState, profiles: readonly Profile[]): ProfileName {
  if (profileByName(profiles, previous.active)) return previous.active;
  const before = new Set(previous.profiles.map((profile) => profile.name));
  const added = profiles.filter((profile) => !before.has(profile.name));
  if (added.length === 1 && profiles.length === previous.profiles.length) return added[0].name;
  return profiles[0]?.name ?? "";
}

// A profile renamed; the active one's name moves along with it. Unchanged when
// the profile is missing or locked, or the name empty or taken by another
// (a change of case alone is a rename).
export function renamedState(state: ProfilesState, from: ProfileName, to: string): ProfilesState {
  const name = normalizeName(to);
  const profile = profileByName(state.profiles, from);
  if (!profile || profile.locked || !name || nameTaken(state.profiles, name, from)) return state;
  return {
    profiles: state.profiles.map((one) => (one === profile ? { ...profile, name } : one)),
    active: state.active === from ? name : state.active,
  };
}

// A profile deleted, its timetables with it. The active one moves to the first
// profile left; deleting the last one starts a fresh default. Unchanged when
// the profile is missing or locked.
export function removedState(state: ProfilesState, name: ProfileName): ProfilesState {
  const profile = profileByName(state.profiles, name);
  if (!profile || profile.locked) return state;
  const profiles = state.profiles.filter((one) => one !== profile);
  if (profiles.length === 0) return withDefault({ ...state, profiles });
  return { profiles, active: state.active === name ? profiles[0].name : state.active };
}

// Undo of `removedState` (the toast's "Undo", DESIGN.md: undo before
// questions). Nothing changed since: the state before, as it was. Else the
// profile goes back to its place and the active one stays, unless its name
// is taken by now.
export function restoredState(
  state: ProfilesState,
  before: ProfilesState,
  after: ProfilesState,
  name: ProfileName,
): ProfilesState {
  // A switch of the active profile keeps the list as it is: it counts too.
  if (state.profiles === after.profiles && state.active === after.active) return before;
  const profile = profileByName(before.profiles, name);
  if (!profile || nameTaken(state.profiles, name)) return state;
  const profiles = [...state.profiles];
  profiles.splice(Math.min(before.profiles.indexOf(profile), profiles.length), 0, profile);
  return { ...state, profiles };
}

// Undo of a removed timetable: back at its place in the profile, unless the
// profile is locked by now or another timetable took the name (in any case).
export function withTimetableBack(profile: Profile, timetable: Timetable, index: number): Profile {
  if (profile.locked || profile.timetables.some((one) => sameName(one.name, timetable.name))) {
    return profile;
  }
  const timetables = [...profile.timetables];
  timetables.splice(Math.min(index, timetables.length), 0, timetable);
  return { ...profile, timetables };
}

// Undo of a subject edit (a deleted class): the timetable as it was, origin
// and refusals too, while it still holds exactly the subjects the edit left,
// switched on and off as then. By content, not identity: a write of another
// tab brings every timetable in anew, the untouched ones too.
export function withTimetableRestored(
  profile: Profile,
  before: Timetable,
  after: Subjects<TimetableSubjectExtra>,
): Profile {
  const held = profile.timetables.find((one) => one.name === before.name);
  if (profile.locked || !held || !sameSubjects(held.subjects, after)) return profile;
  return { ...profile, timetables: profile.timetables.map((one) => (one === held ? before : one)) };
}

function sameSubjects(
  a: Subjects<TimetableSubjectExtra>,
  b: Subjects<TimetableSubjectExtra>,
): boolean {
  if (a === b) return true;
  return (
    a.length === b.length &&
    a.every(
      (subject, { enabled }, i) =>
        enabled === b.getExtra(i).enabled && sameSubject(subject, b.getSubject(i)),
    )
  );
}
