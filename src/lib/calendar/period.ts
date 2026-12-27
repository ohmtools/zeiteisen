import {
  addMonths,
  type Day,
  FIRST_DAY,
  isUsableDay,
  LAST_DAY,
} from "~/lib/days";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";

/** The days a calendar file covers, both included */
export interface Period {
  from: Day;
  to: Day;
}

const likely = (day: Day) =>
  day < FIRST_DAY ? FIRST_DAY : day > LAST_DAY ? LAST_DAY : day;

/** The lecture period, stretched to the single dates of classes switched on */
export function periodOf(
  { lectureStart, lectureEnd }: Semester,
  timetables: Timetable[],
): Period {
  const listed = timetables
    .flatMap(({ entries }) => entries)
    .flatMap(({ isOn, lesson: { when } }) =>
      isOn && when.rhythm === "I" ? when.dates : [],
    )
    .map(({ day }) => day)
    .filter(isUsableDay);
  const days = [likely(lectureStart), likely(lectureEnd), ...listed].sort();
  return { from: days[0], to: days.at(-1)! };
}

/** What to offer without semester dates */
export const firstPeriod = (today: Day): Period => ({
  from: today,
  to: addMonths(today, 4),
});

/** "incomplete" also while a year is typed: the field then says 2, 20 and 202. */
export function wrongWithPeriod({ from, to }: Period) {
  if (!isUsableDay(from) || !isUsableDay(to)) return "incomplete";
  if (to < from) return "endBeforeStart";
}
