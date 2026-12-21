import { useEffect, useRef, useState } from "react";
import { useStorageSync } from "@/hooks/useStorageSync";
import { cleanTimetableName, withCleanNames } from "@/lib/names";
import { requestPersistence } from "@/lib/persist";
import {
  initialState,
  removedState,
  renamedState,
  restoredState,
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
import {
  loadActive,
  loadProfiles,
  PROFILES_KEY,
  saveActive,
  saveProfiles,
} from "@/lib/primitives/storage";
import type { Subjects } from "@/lib/primitives/subject";
import type {
  Timetable,
  TimetableName,
  TimetableSource,
  TimetableSubjectExtra,
} from "@/lib/primitives/timetable";

// Owns `tt.profiles.v1` + `tt.active.v1`. A profile owns its timetables
// outright: there is no shared file store, so nothing folds new files into
// profiles behind the user's back.
export function useProfiles() {
  const [state, setState] = useState<ProfilesState>(() =>
    initialState(loadProfiles(), loadActive()),
  );
  const refused = useRef(false);
  // What storage held on load: writing it back is no change of the user's.
  const loaded = useRef(state.profiles);
  // The profiles another tab wrote, as this tab took them over, and the
  // active profile it went on with (`undefined` until that render): storage
  // holds them already. Writing them back would put this tab's active
  // profile over the one the other tab chose (a restored backup's too); a
  // tab that takes a change over does not act on it. A profile picked here
  // afterwards is written as ever.
  const takenOver = useRef<{ profiles: Profile[]; active?: ProfileName | null } | null>(null);

  // Every change is persisted. The write carries every timetable, so a browser
  // that refuses it costs real data on the next reload — say so once.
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
    // From here on storage holds this tab's list: back on the one taken over
    // ("Undo" brings the very same array back) is a change to write again.
    takenOver.current = null;
    if (saveProfiles(state.profiles)) {
      refused.current = false;
      if (state.profiles !== loaded.current) requestPersistence();
    } else if (!refused.current) {
      refused.current = true;
      toast.error(m.upload_error_storage());
    }
    if (state.active) saveActive(state.active);
  }, [state.profiles, state.active]);

  // Another tab changed the profiles: take them over, or this tab's next
  // write would undo that. This tab keeps its own active profile while it
  // still exists, and follows it when it was renamed there.
  useStorageSync([PROFILES_KEY], () => {
    const profiles = loadProfiles();
    loaded.current = profiles;
    takenOver.current = { profiles };
    setState((previous) => syncedState(previous, profiles));
  });

  const active = profileByName(state.profiles, state.active);

  // Writes the active profile; a locked one refuses it, so callers do not
  // have to check.
  const update = (change: (profile: Profile) => Profile) =>
    setState((previous) => withChange(previous, previous.active, change));

  // What a toast's "Undo" finds when it is pressed, renders after the one
  // that fired it.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  // What can be brought back is not asked about first (DESIGN.md, "Popups"):
  // it happens, and the toast offers "Undo" for a while longer than usual.
  // An "Undo" that later changes rule out says so: the toast is gone after
  // the press, and nothing coming back would look broken.
  const undoToast = (message: string, undo: (state: ProfilesState) => ProfilesState) => {
    const onClick = () => {
      if (undo(latest.current) === latest.current) toast.error(m.toast_undo_refused());
      else setState(undo);
    };
    toast.success(message, { duration: 8000, action: { label: m.undo(), onClick } });
  };

  // A taken name is refused, never suffixed: the dialogs check first, this is
  // the guard behind them. The profile becomes the active one. Returns whether
  // it was added.
  const add = (added: Profile): boolean => {
    // Timetable names become file names; one from a link or a file may not be
    // a valid one yet. The profile's name is checked by the dialogs.
    const profile = { ...added, timetables: withCleanNames(added.timetables) };
    const name = normalizeName(profile.name);
    if (!name || nameTaken(state.profiles, name)) return false;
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

    // A new profile is created with its timetables in ONE state change.
    addProfile: (name: ProfileName, sources: readonly TimetableSource[]) =>
      add(addTimetables({ name, locked: false, timetables: [] }, cleanSources(sources))),
    // An imported profile, whole: from a link (the user typed its name, a
    // taken one is refused) or from a file (already made unique).
    addProfileObject: (profile: Profile) => add(profile),
    // A copy of the profile `source`, unlocked, under a name the user typed;
    // the copy becomes the active one.
    duplicate: (source: ProfileName, name: ProfileName) => {
      const profile = profileByName(state.profiles, source);
      return profile ? add(duplicateProfile(profile, name)) : false;
    },
    // `false` when there is no active profile or it is locked (another tab
    // may have locked it while a dialog was open).
    addTimetables: (sources: readonly TimetableSource[]): boolean => {
      if (!active || active.locked) return false;
      update((profile) => addTimetables(profile, cleanSources(sources)));
      return true;
    },
    // Removing asks nothing: the toast offers "Undo" (DESIGN.md, undo before
    // questions), which puts the timetable back in the profile it left.
    removeTimetable: (name: TimetableName) => {
      // The toast is fired here, not inside the updater: an updater may run
      // twice and would then report the removal twice.
      const removed = timetableByName(active, name);
      if (!active || !removed || active.locked) return;
      const index = active.timetables.indexOf(removed);
      update((profile) => removeTimetable(profile, name));
      undoToast(m.toast_timetable_removed({ name }), (current) =>
        withChange(current, active.name, (profile) => withTimetableBack(profile, removed, index)),
      );
    },
    // A class deleted from a timetable, with "Undo": the timetable as it was
    // (a catalog one turned local by the deletion becomes a catalog one again).
    removeSubject: (name: TimetableName, index: number) => {
      const before = timetableByName(active, name);
      if (!active || !before || active.locked) return;
      const after = before.subjects.withRemoved(index);
      update((profile) => editSubjects(profile, name, after));
      undoToast(m.toast_subject_removed({ timetable: name }), (current) =>
        withChange(current, active.name, (profile) =>
          withTimetableRestored(profile, before, after),
        ),
      );
    },
    renameTimetable: (from: TimetableName, to: string) =>
      update((profile) => renameTimetable(profile, from, to)),
    // An accepted update (new content, same name) or a refused one (the hash
    // joins `rejected`).
    replaceTimetable: (name: TimetableName, next: Timetable) =>
      update((profile) => replaceTimetable(profile, name, next)),
    // The user added, edited or deleted a subject; a catalog timetable turns
    // local.
    editSubjects: (name: TimetableName, subjects: Subjects<TimetableSubjectExtra>) =>
      update((profile) => editSubjects(profile, name, subjects)),

    // A taken name is refused. The active profile's name moves along with it.
    rename: (from: ProfileName, to: string) =>
      setState((previous) => renamedState(previous, from, to)),
    // Deleting a profile deletes its timetables with it: they belong to it.
    // Deleting the last one starts a fresh, empty default. Asks nothing: the
    // toast offers "Undo".
    remove: (name: ProfileName) => {
      const before = state;
      const after = removedState(before, name);
      if (after === before) return;
      setState(after);
      undoToast(m.toast_profile_removed({ name }), (current) =>
        restoredState(current, before, after, name),
      );
    },
    // Lock applies to the profile, not to the live selection: a locked profile
    // keeps everything it stores — its timetables included — until unlocked.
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

// File-safe names; `addTimetables` then makes them unique in the profile.
function cleanSources(sources: readonly TimetableSource[]): TimetableSource[] {
  return sources.map((source) => ({ ...source, name: cleanTimetableName(source.name) }));
}

// The profile `name` changed; the very same state when it is gone or locked, or
// `change` leaves it as it is.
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
