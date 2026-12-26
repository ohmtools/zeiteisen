import { addMonths, type Day, isDay } from "~/lib/days";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";

/** The days a calendar file covers, both included */
export interface Period {
  from: Day;
  to: Day;
}

/** Not the year 26, which a file or a field may say */
const FIRST = "2000-01-01";
const LAST = "2099-12-31";
const isLikely = (day: Day) => FIRST <= day && day <= LAST;
const likely = (day: Day) => (day < FIRST ? FIRST : day > LAST ? LAST : day);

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
    .filter(isLikely);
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
  if (![from, to].every((day) => isDay(day) && isLikely(day)))
    return "incomplete";
  if (to < from) return "endBeforeStart";
}
