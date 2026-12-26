import {
  addMonths,
  type Day,
  daysBetween,
  mondayOf,
  weekdayOf,
} from "~/lib/days";
import { type Column, COLUMNS } from "~/lib/model/lesson";

/** Saturday and Sunday are "other". */
export const columnOf = (day: Day): Column =>
  COLUMNS[Math.min(weekdayOf(day), 6) - 1];

/** Of the seven days of a week those that a column shows */
export const daysIn = (days: Day[], column: Column): Day[] =>
  column === "other" ? days.slice(5) : [days[COLUMNS.indexOf(column)]];

/** The four-week rhythm of the university, from the first week of a semester on */
const CODES = ["U1", "G1", "U2", "G2"] as const;

/** The last 15.03. or 01.10. that a week holds or follows, whatever the file with the dates says */
export function semesterBeginOf(sunday: Day): Day {
  // Four digits, or more: the last week of 9999 ends later.
  const year = sunday.slice(0, -"-MM-DD".length);
  const autumn = `${year}-10-01`;
  return (
    [autumn, `${year}-03-15`].find((begin) => begin <= sunday) ??
    addMonths(autumn, -12)
  );
}

/** From 1 on */
export const semesterWeekOf = ([monday, , , , , , sunday]: Day[]) =>
  daysBetween(mondayOf(semesterBeginOf(sunday)), monday) / 7 + 1;

export const codeOf = (days: Day[]) => CODES[(semesterWeekOf(days) - 1) % 4];
