import * as v from "valibot";

import { filledText, record } from "./checks";
import { type Lesson, LessonSchema, storedLesson } from "./lesson";

/** A lesson in a timetable of the user's */
export interface Entry {
  lesson: Lesson;
  isOn: boolean;
}

/** `path`: below `timetables/` of the catalog, with the file's ending */
export type Origin = { kind: "catalog"; path: string } | { kind: "local" };

export interface Timetable {
  name: string;
  origin: Origin;
  /** Hashes of the updates the user has refused */
  rejected: string[];
  entries: Entry[];
}

export interface Profile {
  name: string;
  isLocked: boolean;
  timetables: Timetable[];
}

const origin = v.variant("kind", [
  v.object({ kind: v.literal("catalog"), path: filledText }),
  v.object({ kind: v.literal("local") }),
]);

/** [format] A lesson and its switch belong together by their place. */
const entries = v.pipe(
  record({
    subjects: v.array(LessonSchema),
    extra: v.array(record({ enabled: v.boolean() })),
  }),
  v.check(({ subjects, extra }) => subjects.length === extra.length),
  v.transform(({ subjects, extra }) =>
    subjects.map((lesson, i): Entry => ({ lesson, isOn: extra[i].enabled })),
  ),
);

const storedEntries = (entries: Entry[]) => ({
  subjects: entries.map(({ lesson }) => storedLesson(lesson)),
  extra: entries.map(({ isOn }) => ({ enabled: isOn })),
});

/** [format] What a file with a profile says of a timetable */
export const sharedFields = { name: filledText, origin, subjects: entries };

const timetable = v.pipe(
  record({
    ...sharedFields,
    rejected: v.optional(v.array(v.string()), () => []),
  }),
  v.transform(({ subjects, ...rest }): Timetable => ({
    ...rest,
    entries: subjects,
  })),
);

export const storedTimetable = (timetable: Timetable) => ({
  name: timetable.name,
  origin: timetable.origin,
  rejected: timetable.rejected,
  subjects: storedEntries(timetable.entries),
});

/** [format] */
export const ProfileSchema: v.GenericSchema<unknown, Profile> = v.pipe(
  record({
    name: filledText,
    locked: v.optional(v.boolean(), false),
    timetables: v.optional(v.array(timetable), () => []),
  }),
  v.transform(({ name, locked, timetables }): Profile => ({
    name,
    isLocked: locked,
    timetables,
  })),
);

/** [format] */
export const storedProfile = ({ name, isLocked, timetables }: Profile) => ({
  name,
  locked: isLocked,
  timetables: timetables.map(storedTimetable),
});
