import * as v from "valibot";

import { minutesOf } from "~/lib/time/testing";
import { type Group, readGroup } from "./groups";
import {
  type Column,
  type Dated,
  type Lesson,
  LessonSchema,
  type Weekly,
} from "./lesson";
import { type Profile, ProfileSchema, type Timetable } from "./profile";
import type { Semester } from "./semester";

interface Given extends Partial<Omit<Lesson, "group">> {
  group?: Group | string;
  /** "08:00-09:30" */
  times?: string;
  room?: string;
  lecturer?: string;
  /** Weekly on this day, on Monday without one … */
  column?: Column;
  rhythm?: Weekly["rhythm"];
  /** … or on these days alone */
  days?: string[];
}

/** On Mondays from 08:00 to 09:30, but for what is given */
export function lesson(name: string, given: Given = {}): Lesson {
  const {
    group,
    times = "08:00-09:30",
    room = "",
    lecturer = "",
    column = "monday",
    rhythm = "A",
    days,
    ...rest
  } = given;
  const [start, end] = times.split("-").map(minutesOf);
  const slot = { start, end, room, lecturer };
  const when: Weekly | Dated = days
    ? { rhythm: "I", dates: days.map((day) => ({ day, ...slot })) }
    : { rhythm, column, ...slot };
  return {
    name,
    kinds: ["SU"],
    isOnDemand: false,
    ...(group && {
      group: typeof group === "string" ? readGroup(group)! : group,
    }),
    when,
    ...rest,
  };
}

export const timetable = (
  name: string,
  lessons: Lesson[],
  rest: Partial<Timetable> = {},
): Timetable => ({
  name,
  origin: { kind: "local" },
  rejected: [],
  entries: lessons.map((lesson) => ({ lesson, isOn: true })),
  ...rest,
});

export const profile = (
  name: string,
  timetables: Timetable[] = [],
): Profile => ({ name, isLocked: false, timetables });

export const SEMESTER: Semester = {
  year: 2026,
  lectureStart: "2026-10-01",
  lectureEnd: "2027-01-22",
  events: [],
};

// From how they are stored, as the reference values hold them
export const lessonIn = (stored: unknown) => v.parse(LessonSchema, stored);
export const lessonsIn = (stored: unknown[]) => stored.map(lessonIn);
export const profileIn = (stored: unknown) => v.parse(ProfileSchema, stored);
export const profilesIn = (stored: unknown[]) => stored.map(profileIn);
export const timetablesIn = (stored: unknown) =>
  profileIn({ name: "Plan A", timetables: stored }).timetables;
/** When a class meets */
export const whenIn = (repeat: unknown) =>
  lessonIn({ repeat, name: "A", kind: ["SU"] }).when;
