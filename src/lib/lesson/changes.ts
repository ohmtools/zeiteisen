import { groupKey } from "~/lib/groups/keys";
import { type Lesson, sameLesson } from "~/lib/model/lesson";
import {
  type Entry,
  storedTimetable,
  type Timetable,
} from "~/lib/model/profile";
import type { Change } from "~/lib/profiles/held";
import { timetableIn, withTimetable } from "~/lib/profiles/timetables";

export interface Found {
  timetable: string;
  entry: { place: number; lesson: Lesson };
}

/** Whatever the user changes ends the updates from the catalog. */
const lessonsChanged =
  (name: string, next: (entries: Entry[]) => Entry[]): Change =>
  (profile) => {
    const timetable = timetableIn(profile, name);
    const entries = timetable && next(timetable.entries);
    if (!entries || entries === timetable.entries) return profile;
    return withTimetable(profile, timetable, {
      ...timetable,
      origin: { kind: "local" },
      rejected: [],
      entries,
    });
  };

/** At the end, switched on */
export const lessonAdded = (timetable: string, lesson: Lesson) =>
  lessonsChanged(timetable, (entries) => [...entries, { lesson, isOn: true }]);

const isStillAt = (entries: Entry[], { place, lesson }: Found["entry"]) =>
  place < entries.length && sameLesson(entries[place].lesson, lesson);

/** What is remembered belongs to the group and does not go into another one. */
const edited = (entry: Entry, lesson: Lesson): Entry =>
  groupKey(entry.lesson) === groupKey(lesson)
    ? { ...entry, lesson }
    : { lesson, isOn: entry.isOn };

export const lessonEdited = ({ timetable, entry }: Found, lesson: Lesson) =>
  lessonsChanged(timetable, (entries) =>
    isStillAt(entries, entry)
      ? entries.with(entry.place, edited(entries[entry.place], lesson))
      : entries,
  );

export const lessonRemoved = ({ timetable, entry }: Found) =>
  lessonsChanged(timetable, (entries) =>
    isStillAt(entries, entry) ? entries.toSpliced(entry.place, 1) : entries,
  );

const written = (timetable: Timetable) =>
  JSON.stringify(storedTimetable(timetable));

/** Undoes a change that made `after` of `before`, unless the timetable was changed since */
export const timetableRestored =
  (before: Timetable, after: Timetable): Change =>
  (profile) => {
    const now = timetableIn(profile, after.name);
    return now && written(now) === written(after)
      ? withTimetable(profile, now, before)
      : profile;
  };
