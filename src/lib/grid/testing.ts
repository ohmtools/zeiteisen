import { readGroup } from "~/lib/model/groups";
import type { Column, Dated, Lesson, Weekly } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import { minutesOf } from "~/lib/time/testing";

interface Given extends Partial<Omit<Lesson, "group" | "when">> {
  group?: string;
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
    ...(group && { group: readGroup(group)! }),
    ...rest,
    when,
  };
}

export const timetable = (name: string, lessons: Lesson[]): Timetable => ({
  name,
  origin: { kind: "local" },
  rejected: [],
  entries: lessons.map((lesson) => ({ lesson, isOn: true })),
});
