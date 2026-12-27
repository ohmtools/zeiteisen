import { addDays, type Day, daysBetween, LAST_DAY, mondayOf } from "~/lib/days";
import { columnOf } from "~/lib/grid/places";
import { type Column, COLUMNS } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { dateText, dateWithWeekday } from "./labels";
import { type Occurrence, occurrencesIn, weekOf } from "./occurrences";
import type { SayTime } from "./say";

/** The first class that follows an empty week */
export interface Next {
  /** The Monday of its week */
  week: Day;
  /** Where it stands there */
  column: Column;
  /** None for a weekly class on "other" */
  day: Day | null;
}

const EIGHT_WEEKS = 8 * 7;

/** From Monday on, without a date first, then by the clock */
const byTime = (one: Occurrence, other: Occurrence) =>
  COLUMNS.indexOf(one.column) - COLUMNS.indexOf(other.column) ||
  (one.day ?? "").localeCompare(other.day ?? "") ||
  one.start - other.start ||
  one.end - other.end;

/** However far it is. `null`: nothing follows. */
export function nextAfter(
  monday: Day,
  timetables: Timetable[],
  semester: Semester | null,
): Next | null {
  const whens = timetables.flatMap(({ entries }) =>
    entries.filter(({ isOn }) => isOn).map(({ lesson }) => lesson.when),
  );
  const firstIn = (monday: Day): Next | null => {
    const week = weekOf(monday, semester);
    const [first] = whens
      .flatMap((when) => occurrencesIn(week, when))
      .sort(byTime);
    if (!first) return null;
    return { week: monday, column: columnOf(first), day: first.day };
  };

  const sunday = addDays(monday, 6);
  const [listed] = whens
    .flatMap((when) => (when.rhythm === "I" ? when.dates : []))
    .map(({ day }) => day)
    .filter((day) => sunday < day)
    .sort();
  // A weekly class comes by then or never again: after that only listed dates are left.
  const last = whens.some(({ rhythm }) => rhythm !== "I")
    ? (semester?.lectureEnd ?? addDays(monday, EIGHT_WEEKS))
    : sunday;
  const weeks = Math.min(
    ...[last, listed ?? last, LAST_DAY].map(
      (day) => daysBetween(monday, day) / 7,
    ),
  );
  // Before the lectures only listed dates are held. A mistyped year would be thousands of weeks away.
  const start = semester?.lectureStart ?? monday;
  const first = Math.max(1, daysBetween(monday, mondayOf(start)) / 7);
  for (let i = first; i <= weeks; i++) {
    const next = firstIn(addDays(monday, i * 7));
    if (next) return next;
  }
  return listed ? firstIn(mondayOf(listed)) : null;
}

export const nextTexts = ({ week, day }: Next, say: SayTime) => ({
  text: day
    ? say("emptyWeekNextDate", { date: dateWithWeekday(day, say) })
    : say("emptyWeekNextWeek", { date: dateText(week, say) }),
  button: say("emptyWeekJump", { date: dateText(week, say) }),
});
