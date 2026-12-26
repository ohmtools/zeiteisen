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

/**
 * Where the hours of today begin on a screen too low for all: at the class that runs, of several the one
 * that began last, else at the next one. `null`: none is left, and they begin at the top.
 */
export function openingMinute(
  today: Pick<Slot, "start" | "end">[],
  minutes: number,
): number | null {
  const starts = today
    .filter(({ end }) => minutes < end)
    .map(({ start }) => start);
  const running = starts.filter((start) => start <= minutes);
  if (running.length) return Math.max(...running);
  return starts.length ? Math.min(...starts) : null;
}
