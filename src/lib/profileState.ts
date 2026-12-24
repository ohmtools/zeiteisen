import { m } from "@/i18n";
import { withCleanNames } from "@/lib/names";
import { nameTaken, profileByName, type Profile, type ProfileName } from "@/lib/primitives/profile";
import { normalizeName, sameName, uniqueName } from "@/lib/primitives/name";
import { loadProfiles, saveActive, saveProfiles } from "@/lib/primitives/storage";
import { sameSubject, type Subjects } from "@/lib/primitives/subject";
import type { Timetable, TimetableSubjectExtra } from "@/lib/primitives/timetable";

export type ProfilesState = { profiles: Profile[]; active: ProfileName };

// A first visit: one empty profile, not locked, as its lock is the way on.
export function isUnused(profiles: readonly Profile[]): boolean {
  return (
    profiles.length <= 1 && profiles.every((one) => !one.locked && one.timetables.length === 0)
  );
}

export function freeProfileName(profiles: readonly Profile[]): ProfileName {
  return uniqueName(
    profiles.map((one) => one.name),
    m.profile_default(),
  );
}

export function withDefault(state: ProfilesState): ProfilesState {
  const profile: Profile = {
    name: freeProfileName(state.profiles),
    locked: false,
    timetables: [],
  };
  return { active: profile.name, profiles: [...state.profiles, profile] };
}

export function initialState(profiles: Profile[], stored: ProfileName | null): ProfilesState {
  const state: ProfilesState = {
    profiles,
    active: stored && profileByName(profiles, stored) ? stored : (profiles[0]?.name ?? ""),
  };
  return profileByName(state.profiles, state.active) ? state : withDefault(state);
}

export function syncedState(previous: ProfilesState, profiles: Profile[]): ProfilesState {
  const next = { profiles, active: followActive(previous, profiles) };
  return profileByName(profiles, next.active) ? next : withDefault(next);
}

export function saveState(profiles: readonly Profile[], active: ProfileName): boolean {
  const saved = saveProfiles(profiles);
  if (active && (saved || profileByName(loadProfiles(), active))) saveActive(active);
  return saved;
}

export function renamedIn<T extends { name: string }>(
  before: readonly T[],
  after: readonly T[],
): { from: T; to: T } | null {
  const missing = (from: readonly T[], held: readonly T[]) =>
    from.filter((one) => !held.some((other) => other.name === one.name));
  const gone = missing(before, after);
  const added = missing(after, before);
  return gone.length === 1 && added.length === 1 ? { from: gone[0], to: added[0] } : null;
}

function followActive(previous: ProfilesState, profiles: readonly Profile[]): ProfileName {
  if (profileByName(profiles, previous.active)) return previous.active;
  const renamed = renamedIn(previous.profiles, profiles);
  return renamed?.to.name ?? profiles[0]?.name ?? "";
}

const replaced = (profiles: readonly Profile[], old: Profile, next: Profile) =>
  profiles.map((one) => (one === old ? next : one));

// Every one of these gives back the very same state where it changes nothing.
export function changedState(
  state: ProfilesState,
  name: ProfileName,
  change: (profile: Profile) => Profile,
): ProfilesState {
  const profile = profileByName(state.profiles, name);
  if (!profile || profile.locked) return state;
  const next = change(profile);
  return next === profile ? state : { ...state, profiles: replaced(state.profiles, profile, next) };
}

export function selectedState(state: ProfilesState, name: ProfileName): ProfilesState {
  return profileByName(state.profiles, name) ? { ...state, active: name } : state;
}

export function addedState(state: ProfilesState, added: Profile): ProfilesState {
  const name = normalizeName(added.name);
  if (!name || nameTaken(state.profiles, name)) return state;
  const profile = { ...added, name, timetables: withCleanNames(added.timetables) };
  return { active: name, profiles: [...state.profiles, profile] };
}

export function lockToggledState(state: ProfilesState): ProfilesState {
  const profile = profileByName(state.profiles, state.active);
  if (!profile) return state;
  const next = { ...profile, locked: !profile.locked };
  return { ...state, profiles: replaced(state.profiles, profile, next) };
}

export function renamedState(state: ProfilesState, from: ProfileName, to: string): ProfilesState {
  const name = normalizeName(to);
  const profile = profileByName(state.profiles, from);
  if (!profile || profile.locked || !name || nameTaken(state.profiles, name, from)) return state;
  return {
    profiles: replaced(state.profiles, profile, { ...profile, name }),
    active: state.active === from ? name : state.active,
  };
}

export function removedState(state: ProfilesState, name: ProfileName): ProfilesState {
  const profile = profileByName(state.profiles, name);
  if (!profile || profile.locked) return state;
  const profiles = state.profiles.filter((one) => one !== profile);
  if (profiles.length === 0) return withDefault({ ...state, profiles });
  return { profiles, active: state.active === name ? profiles[0].name : state.active };
}

export function restoredState(
  state: ProfilesState,
  before: ProfilesState,
  after: ProfilesState,
  name: ProfileName,
): ProfilesState {
  if (state.profiles === after.profiles && state.active === after.active) return before;
  const profile = profileByName(before.profiles, name);
  if (!profile || nameTaken(state.profiles, name)) return state;
  const profiles = [...state.profiles];
  profiles.splice(Math.min(before.profiles.indexOf(profile), profiles.length), 0, profile);
  return { ...state, profiles };
}

export function withTimetableBack(profile: Profile, timetable: Timetable, index: number): Profile {
  if (profile.locked || profile.timetables.some((one) => sameName(one.name, timetable.name))) {
    return profile;
  }
  const timetables = [...profile.timetables];
  timetables.splice(Math.min(index, timetables.length), 0, timetable);
  return { ...profile, timetables };
}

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
