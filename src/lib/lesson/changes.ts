import type { Lesson } from "~/lib/model/lesson";
import type { Entry, Timetable } from "~/lib/model/profile";

/** Whatever the user changes ends the updates from the catalog. */
const own = (timetable: Timetable, entries: Entry[]): Timetable => ({
  ...timetable,
  origin: { kind: "local" },
  rejected: [],
  entries,
});

/** The new lesson stands at the end, switched on. */
export const withLesson = (timetable: Timetable, lesson: Lesson) =>
  own(timetable, [...timetable.entries, { lesson, isOn: true }]);

export const withEdited = (
  timetable: Timetable,
  place: number,
  lesson: Lesson,
) =>
  own(
    timetable,
    timetable.entries.map((entry, i) =>
      i === place ? { ...entry, lesson } : entry,
    ),
  );

export const withoutLesson = (timetable: Timetable, place: number) =>
  own(
    timetable,
    timetable.entries.filter((_, i) => i !== place),
  );
