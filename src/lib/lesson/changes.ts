import { type Lesson, sameLesson } from "~/lib/model/lesson";
import {
  type Entry,
  type Profile,
  storedTimetable,
  type Timetable,
} from "~/lib/model/profile";

// For `changed` of `lib/profiles/held.ts`: the same profile says that it cannot be done.
type Change = (profile: Profile) => Profile;

/** A class where it was found */
export interface Found {
  timetable: string;
  entry: { place: number; lesson: Lesson };
}

/** Whatever the user changes ends the updates from the catalog. */
const withEntries =
  (name: string, next: (entries: Entry[]) => Entry[]): Change =>
  (profile) => {
    const timetable = timetableIn(profile, name);
    const entries = timetable && next(timetable.entries);
    if (!entries || entries === timetable.entries) return profile;
    return {
      ...profile,
      timetables: profile.timetables.map((one) =>
        one === timetable
          ? { ...one, origin: { kind: "local" }, rejected: [], entries }
          : one,
      ),
    };
  };

export const timetableIn = (profile: Profile, name: string) =>
  profile.timetables.find((one) => one.name === name);

/** At the end, switched on */
export const lessonAdded = (timetable: string, lesson: Lesson) =>
  withEntries(timetable, (entries) => [...entries, { lesson, isOn: true }]);

const isStillAt = (entries: Entry[], { place, lesson }: Found["entry"]) =>
  place < entries.length && sameLesson(entries[place].lesson, lesson);

export const lessonEdited = ({ timetable, entry }: Found, lesson: Lesson) =>
  withEntries(timetable, (entries) =>
    isStillAt(entries, entry)
      ? entries.with(entry.place, { ...entries[entry.place], lesson })
      : entries,
  );

export const lessonRemoved = ({ timetable, entry }: Found) =>
  withEntries(timetable, (entries) =>
    isStillAt(entries, entry) ? entries.toSpliced(entry.place, 1) : entries,
  );

const written = (timetable: Timetable) =>
  JSON.stringify(storedTimetable(timetable));

/** Undoes a change that made `after` of `before`, unless the timetable was changed since */
export const timetableRestored =
  (before: Timetable, after: Timetable): Change =>
  (profile) => {
    const now = timetableIn(profile, after.name);
    if (!now || written(now) !== written(after)) return profile;
    return {
      ...profile,
      timetables: profile.timetables.map((one) => (one === now ? before : one)),
    };
  };
