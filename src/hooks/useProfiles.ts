import { useEffect, useRef, useState } from "react";
import { useStorageSync } from "@/hooks/useStorageSync";
import { cleanTimetableName, withCleanNames } from "@/lib/names";
import { requestPersistence } from "@/lib/persist";
import { setUnsaved } from "@/lib/reload";
import {
  initialState,
  removedState,
  renamedState,
  restoredState,
  saveState,
  syncedState,
  withTimetableBack,
  withTimetableRestored,
  type ProfilesState,
} from "@/lib/profileState";
import { toast } from "@/lib/ohmtools/toast";
import { m } from "@/i18n";
import { normalizeName } from "@/lib/primitives/name";
import {
  addTimetables,
  duplicateProfile,
  editSubjects,
  nameTaken,
  profileByName,
  removeTimetable,
  renameTimetable,
  replaceTimetable,
  setEnabled,
  timetableByName,
  type Profile,
  type ProfileName,
} from "@/lib/primitives/profile";
import { loadActive, loadProfiles, PROFILES_KEY, saveActive } from "@/lib/primitives/storage";
import type { Subjects } from "@/lib/primitives/subject";
import type {
  Timetable,
  TimetableName,
  TimetableSource,
  TimetableSubjectExtra,
} from "@/lib/primitives/timetable";

export type DeletionToast = { describe: (description: string) => void };

export function useProfiles() {
  // A stored profile that no longer reads is dropped without a word, the next
  // write overwrites it (user decision, 2026-12-21: no user has such a one).
  const [state, setState] = useState<ProfilesState>(() =>
    initialState(loadProfiles(), loadActive()),
  );
  // Every change writes all of it: one toast until a write succeeds again.
  const refused = useRef(false);
  const loaded = useRef(state.profiles);
  // Storage holds what another tab wrote already: writing it back would put this
  // tab's active profile over the one chosen there.
  const takenOver = useRef<{ profiles: Profile[]; active?: ProfileName | null } | null>(null);

  useEffect(() => {
    const over = takenOver.current;
    if (over?.profiles === state.profiles) {
      if (over.active === undefined) over.active = state.active;
      else if (state.active !== over.active) {
        if (state.active) saveActive(state.active);
        over.active = null;
      }
      return;
    }
    // From here on written as ever, also an "Undo" back to the very list taken over.
    takenOver.current = null;
    const saved = saveState(state.profiles, state.active);
    setUnsaved("profiles", !saved);
    if (saved) {
      refused.current = false;
      if (state.profiles !== loaded.current) requestPersistence();
    } else if (!refused.current) {
      refused.current = true;
      toast.error(m.upload_error_storage());
    }
  }, [state.profiles, state.active]);

  useStorageSync([PROFILES_KEY], () => {
    const profiles = loadProfiles();
    loaded.current = profiles;
    takenOver.current = { profiles };
    refused.current = false;
    setUnsaved("profiles", false);
    setState((previous) => syncedState(previous, profiles));
  });

  const active = profileByName(state.profiles, state.active);

  const update = (change: (profile: Profile) => Profile) =>
    setState((previous) => withChange(previous, previous.active, change));

  // For what waited on a download: its closure still holds the state of the click.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  // Never from inside a state updater, which may run twice.
  const undoToast = (
    message: string,
    undo: (state: ProfilesState) => ProfilesState,
  ): DeletionToast => {
    const onClick = () => {
      // The button is gone after the press either way.
      if (undo(latest.current) === latest.current) toast.error(m.toast_undo_refused());
      else setState(undo);
    };
    const options = { duration: 8000, action: { label: m.undo(), onClick } };
    const id = toast.success(message, options);
    return { describe: (description) => toast.success(message, { ...options, id, description }) };
  };

  // `false` when another tab took the name meanwhile: the dialog, which checks it
  // first, stays open.
  const add = (added: Profile): boolean => {
    const profile = { ...added, timetables: withCleanNames(added.timetables) };
    const name = normalizeName(profile.name);
    if (!name || nameTaken(latest.current.profiles, name)) return false;
    setState((previous) => {
      if (nameTaken(previous.profiles, name)) return previous;
      return { active: name, profiles: [...previous.profiles, { ...profile, name }] };
    });
    return true;
  };

  return {
    profiles: state.profiles,
    activeName: state.active,
    active,
    timetables: active?.timetables ?? [],
    locked: active?.locked ?? false,

    setEnabled: (name: TimetableName, indexes: readonly number[], enabled: boolean) =>
      update((profile) => setEnabled(profile, name, indexes, enabled)),
    select: (name: ProfileName) =>
      setState((previous) =>
        profileByName(previous.profiles, name) ? { ...previous, active: name } : previous,
      ),

    addProfile: (name: ProfileName, sources: readonly TimetableSource[]) =>
      add(addTimetables({ name, locked: false, timetables: [] }, cleanSources(sources))),
    addProfileObject: (profile: Profile) => add(profile),
    duplicate: (source: ProfileName, name: ProfileName) => {
      const profile = profileByName(state.profiles, source);
      return profile ? add(duplicateProfile(profile, name)) : false;
    },
    addTimetables: (sources: readonly TimetableSource[]): boolean => {
      const { profiles, active: name } = latest.current;
      if (profileByName(profiles, name)?.locked !== false) return false;
      update((profile) => addTimetables(profile, cleanSources(sources)));
      return true;
    },
    removeTimetable: (name: TimetableName) => {
      const removed = timetableByName(active, name);
      if (!active || !removed || active.locked) return;
      const index = active.timetables.indexOf(removed);
      update((profile) => removeTimetable(profile, name));
      return undoToast(m.toast_timetable_removed({ name }), (current) =>
        withChange(current, active.name, (profile) => withTimetableBack(profile, removed, index)),
      );
    },
    removeSubject: (name: TimetableName, index: number) => {
      const before = timetableByName(active, name);
      if (!active || !before || active.locked) return;
      const after = before.subjects.withRemoved(index);
      update((profile) => editSubjects(profile, name, after));
      return undoToast(m.toast_subject_removed({ timetable: name }), (current) =>
        withChange(current, active.name, (profile) =>
          withTimetableRestored(profile, before, after),
        ),
      );
    },
    renameTimetable: (from: TimetableName, to: string) =>
      update((profile) => renameTimetable(profile, from, to)),
    replaceTimetable: (name: TimetableName, next: Timetable) =>
      update((profile) => replaceTimetable(profile, name, next)),
    editSubjects: (name: TimetableName, subjects: Subjects<TimetableSubjectExtra>) =>
      update((profile) => editSubjects(profile, name, subjects)),

    rename: (from: ProfileName, to: string) =>
      setState((previous) => renamedState(previous, from, to)),
    remove: (name: ProfileName) => {
      const before = state;
      const after = removedState(before, name);
      if (after === before) return;
      setState(after);
      return undoToast(m.toast_profile_removed({ name }), (current) =>
        restoredState(current, before, after, name),
      );
    },
    toggleLock: () =>
      setState((previous) => {
        const profile = profileByName(previous.profiles, previous.active);
        if (!profile) return previous;
        return {
          ...previous,
          profiles: replace(previous.profiles, profile, { ...profile, locked: !profile.locked }),
        };
      }),
  };
}

function cleanSources(sources: readonly TimetableSource[]): TimetableSource[] {
  return sources.map((source) => ({ ...source, name: cleanTimetableName(source.name) }));
}

function withChange(
  state: ProfilesState,
  name: ProfileName,
  change: (profile: Profile) => Profile,
): ProfilesState {
  const profile = profileByName(state.profiles, name);
  if (!profile || profile.locked) return state;
  const next = change(profile);
  if (next === profile) return state;
  return { ...state, profiles: replace(state.profiles, profile, next) };
}

function replace(profiles: Profile[], old: Profile, next: Profile): Profile[] {
  return profiles.map((one) => (one === old ? next : one));
}
