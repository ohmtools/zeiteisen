import {
  addDays,
  type Day,
  FIRST_DAY,
  isUsableDay,
  LAST_DAY,
  mondayOf,
} from "~/lib/days";
import type { Lesson, SingleDate } from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import { occurrencesIn, type Week, weekOf } from "~/lib/time/occurrences";

/** When classes are held. A weekly one on "other" has no date, so no link can lead to it. */
export interface Dates {
  /** By day and start: of the lecture period, without one from 8 weeks ago to 26 ahead; listed ones all */
  of: (lesson: Lesson) => SingleDate[];
  /** On any day, however far */
  on: (lesson: Lesson, day: Day) => SingleDate[];
}

export const byTime = (a: SingleDate, b: SingleDate) =>
  a.day === b.day ? a.start - b.start : a.day < b.day ? -1 : 1;

/** Keeps what it has computed: one for as long as semester and today stay the same. */
export function createDates(semester: Semester | null, today: Day): Dates {
  const weeks = new Map<Day, Week>();
  const weekAt = (monday: Day) => {
    const week = weeks.get(monday) ?? weekOf(monday, semester);
    weeks.set(monday, week);
    return week;
  };
  const inWeek = (lesson: Lesson, monday: Day) =>
    occurrencesIn(weekAt(monday), lesson.when).flatMap(
      ({ day, column: _, ...slot }) => (day ? [{ day, ...slot }] : []),
    );

  let mondays: Day[] | undefined;
  const mondaysOfRange = () => {
    if (mondays) return mondays;
    mondays = [];
    const from = semester?.lectureStart ?? addDays(today, -8 * 7);
    const to = semester?.lectureEnd ?? addDays(today, 26 * 7);
    // A period of centuries would take minutes.
    const last = to < LAST_DAY ? to : LAST_DAY;
    for (
      let monday = mondayOf(from > FIRST_DAY ? from : FIRST_DAY);
      monday <= last;
      monday = addDays(monday, 7)
    )
      mondays.push(monday);
    return mondays;
  };

  const known = new WeakMap<Lesson, SingleDate[]>();
  const find = (lesson: Lesson) =>
    lesson.when.rhythm === "I"
      ? lesson.when.dates.filter(({ day }) => isUsableDay(day)).toSorted(byTime)
      : mondaysOfRange().flatMap((monday) => inWeek(lesson, monday));
  return {
    of: (lesson) => {
      const dates = known.get(lesson) ?? find(lesson);
      known.set(lesson, dates);
      return dates;
    },
    on: (lesson, day) =>
      inWeek(lesson, mondayOf(day)).filter((date) => date.day === day),
  };
}
