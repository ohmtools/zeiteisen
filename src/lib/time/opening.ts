import {
  addDays,
  type Day,
  type Moment,
  mondayOf,
  weekdayOf,
} from "~/lib/days";
import type { Column, Slot } from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import { columnOf } from "./weeks";

export type View = "week" | "general";

/** From then on a phone shows the next day. */
const EVENING = 19 * 60;

/** The Monday of the week the app opens on: on a Sunday the one ahead */
export const openingWeek = (day: Day): Day => mondayOf(addDays(day, 1));

/** The day whose classes come next */
export const nextDay = ({ day, minutes }: Moment): Day =>
  minutes >= EVENING ? addDays(day, 1) : day;

/** The day a phone opens on */
export const openingColumn = (now: Moment): Column =>
  weekdayOf(now.day) === 7 ? "monday" : columnOf(nextDay(now));

/** The column marked as today: none at the weekend and in every other week */
export function todayIn(monday: Day, today: Day): Column | null {
  const column = columnOf(today);
  return column !== "other" && mondayOf(today) === monday ? column : null;
}

export function openingView(
  today: Day,
  semester: Pick<Semester, "lectureStart" | "lectureEnd"> | null,
): View {
  if (!semester) return "general";
  const monday = openingWeek(today);
  const from = today > monday ? today : monday;
  return from <= semester.lectureEnd &&
    semester.lectureStart <= addDays(monday, 6)
    ? "week"
    : "general";
}

/** What today opens at on a screen too low for all hours: the class that began last of those that run, else the next */
export function openingClass(
  today: Pick<Slot, "start" | "end">[],
  minutes: number,
): Pick<Slot, "start" | "end"> | null {
  const left = today
    .filter(({ end }) => minutes < end)
    .sort((a, b) => a.start - b.start);
  return left.findLast(({ start }) => start <= minutes) ?? left[0] ?? null;
}
