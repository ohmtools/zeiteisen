import * as v from "valibot";

import type { Day } from "~/lib/days";
import type { Both } from "~/lib/language";
import { both, day, record, wholeNumber } from "./checks";

export interface SemesterEvent {
  title: Both;
  startDate: Day;
  /** Itself included. Left out: one day. Before the start: the event counts nowhere. */
  endDate?: Day;
  noLectures: boolean;
  description?: Both;
}

export interface Semester {
  year: number;
  lectureStart: Day;
  lectureEnd: Day;
  events: SemesterEvent[];
}

const event = record({
  title: both,
  startDate: day,
  endDate: v.optional(day),
  noLectures: v.optional(v.boolean(), false),
  description: v.optional(both),
});

/** [format] */
export const SemesterSchema: v.GenericSchema<unknown, Semester> = v.pipe(
  record({
    year: v.pipe(wholeNumber, v.minValue(1900), v.maxValue(2999)),
    lectureStart: day,
    lectureEnd: day,
    events: v.optional(v.array(event), () => []),
  }),
  v.forward(
    v.check(
      ({ lectureStart, lectureEnd }) => lectureStart <= lectureEnd,
      "lectureEndBeforeStart",
    ),
    ["lectureEnd"],
  ),
);
