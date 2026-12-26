import {
  addDays,
  type Day,
  daysBetween,
  isoWeekOf,
  mondayOf,
  weekdayOf,
} from "~/lib/days";
import type { Column, Slot } from "~/lib/model/lesson";
import type { SayTime } from "./say";

const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

const weekdayText = (day: Day, say: SayTime) =>
  say(WEEKDAYS[weekdayOf(day) - 1]);

/** "Mo", "Sonstige" */
export const columnText = (column: Column, say: SayTime) =>
  say(column === "other" ? "otherDays" : column);

/** "9" */
export const dayOfMonth = (day: Day) => String(Number(day.slice(8)));

/** "9.10.", "10/9" */
export const dateText = (day: Day, say: SayTime) =>
  say("date", { day: dayOfMonth(day), month: Number(day.slice(5, 7)) });

/** "Fr., 9.10.", "Fri, 10/9" */
export const dateWithWeekday = (day: Day, say: SayTime) =>
  say("dateWithWeekday", {
    weekday: weekdayText(day, say),
    date: dateText(day, say),
  });

/** "Fr 9.10.", as the days of the bar are written */
export const dateWithDay = (day: Day, say: SayTime) =>
  `${weekdayText(day, say)} ${dateText(day, say)}`;

/** "08:00" */
export const clockText = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");

/** "08:00–09:30" */
export const timesText = ({ start, end }: Pick<Slot, "start" | "end">) =>
  `${clockText(start)}–${clockText(end)}`;

/** "Diese Woche", by the calendar: on a Sunday the app opens on "Nächste Woche". */
export function relativeWeek(monday: Day, today: Day, say: SayTime) {
  const weeks = daysBetween(mondayOf(today), monday) / 7;
  if (weeks === 0) return say("weekThis");
  if (weeks === 1) return say("weekNext");
  if (weeks === -1) return say("weekLast");
  return weeks > 0
    ? say("weeksAhead", { count: weeks })
    : say("weeksAgo", { count: -weeks });
}

/** "KW 43" */
export const weekNumber = (monday: Day, say: SayTime) =>
  say("weekNumber", { number: isoWeekOf(monday) });

/** "19.10.–25.10." */
export const weekRange = (monday: Day, say: SayTime) =>
  `${dateText(monday, say)}–${dateText(addDays(monday, 6), say)}`;
