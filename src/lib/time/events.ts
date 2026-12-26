import type { Day } from "~/lib/days";
import { type Column, COLUMNS } from "~/lib/model/lesson";
import type { Semester, SemesterEvent } from "~/lib/model/semester";
import { daysIn } from "./weeks";

/** An event that ends before it begins touches no day. */
const touches = ({ startDate, endDate = startDate }: SemesterEvent, day: Day) =>
  startDate <= day && day <= endDate;

const compare = (one: Day, other: Day) =>
  one < other ? -1 : Number(one > other);

/** Days without lectures first, then the earlier start, the later end, the order in the file */
const byWeight = (one: SemesterEvent, other: SemesterEvent) =>
  Number(other.noLectures) - Number(one.noLectures) ||
  compare(one.startDate, other.startDate) ||
  compare(other.endDate ?? other.startDate, one.endDate ?? one.startDate);

/** The events of a week, given its seven days, by the columns that they touch */
export function eventsIn(
  days: Day[],
  semester: Semester | null,
): Record<Column, SemesterEvent[]> {
  const sorted = semester?.events.toSorted(byWeight) ?? [];
  return Object.fromEntries(
    COLUMNS.map((column) => [
      column,
      sorted.filter((event) =>
        daysIn(days, column).some((day) => touches(event, day)),
      ),
    ]),
  ) as Record<Column, SemesterEvent[]>;
}

/** A chip of the all-day row: neighbouring days with the same events share one. */
export interface AllDay {
  columns: Column[];
  events: SemesterEvent[];
}

export function allDayOf(events: Record<Column, SemesterEvent[]>): AllDay[] {
  const chips: AllDay[] = [];
  let last: SemesterEvent[] = [];
  for (const column of COLUMNS) {
    const here = events[column];
    const isSame =
      here.length === last.length &&
      here.every((event, i) => event === last[i]);
    if (here.length && isSame) chips.at(-1)!.columns.push(column);
    else if (here.length) chips.push({ columns: [column], events: here });
    last = here;
  }
  return chips;
}

/** For "other" it has to hold for the whole week. */
const isSoIn = (days: Day[], column: Column, isSo: (day: Day) => boolean) =>
  (column === "other" ? days : daysIn(days, column)).every(isSo);

/** The columns that say "Vorlesungsfrei" */
export const freeColumns = (days: Day[], semester: Semester | null) => {
  const free = semester?.events.filter(({ noLectures }) => noLectures) ?? [];
  return COLUMNS.filter((column) =>
    isSoIn(days, column, (day) => free.some((event) => touches(event, day))),
  );
};

export const columnsOutside = (days: Day[], semester: Semester | null) =>
  COLUMNS.filter((column) =>
    isSoIn(
      days,
      column,
      (day) =>
        !!semester &&
        (day < semester.lectureStart || semester.lectureEnd < day),
    ),
  );
