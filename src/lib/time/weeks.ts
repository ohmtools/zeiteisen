import {
  addDays,
  type Day,
  daysBetween,
  mondayOf,
  weekdayOf,
} from "~/lib/days";
import { type Column, COLUMNS } from "~/lib/model/lesson";

/** Saturday and Sunday are "other". */
export const columnOf = (day: Day): Column =>
  COLUMNS[Math.min(weekdayOf(day), 5)];

/** The day of a column in the week of a Monday; "other" has two. */
export const dayIn = (monday: Day, column: Column): Day | null =>
  column === "other" ? null : addDays(monday, COLUMNS.indexOf(column));

export const sundayOf = (monday: Day): Day => addDays(monday, 6);

/** The four-week rhythm of the university, from the first week of a semester on */
const CODES = ["U1", "G1", "U2", "G2"] as const;

/** The last 15.03. or 01.10. that a week holds or follows, whatever the file with the dates says */
export function semesterBeginOf(monday: Day): Day {
  const sunday = sundayOf(monday);
  const year = sunday.slice(0, 4);
  if (sunday >= `${year}-10-01`) return `${year}-10-01`;
  if (sunday >= `${year}-03-15`) return `${year}-03-15`;
  return `${addDays(`${year}-01-01`, -1).slice(0, 4)}-10-01`;
}

export const semesterWeekOf = (monday: Day) =>
  daysBetween(mondayOf(semesterBeginOf(monday)), monday) / 7 + 1;

export const codeOf = (monday: Day) => CODES[(semesterWeekOf(monday) - 1) % 4];
