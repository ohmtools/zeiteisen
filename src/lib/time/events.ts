import { addDays, type Day } from "~/lib/days";
import { type Column, COLUMNS } from "~/lib/model/lesson";
import type { Semester, SemesterEvent } from "~/lib/model/semester";
import { dayIn, sundayOf } from "./weeks";

/** Of an event whose end lies before its start no day is touched. */
function touches(
  { startDate, endDate = startDate }: SemesterEvent,
  from: Day,
  to: Day,
) {
  return startDate <= endDate && startDate <= to && from <= endDate;
}

/** Days without lectures first, then the earlier start, the later end, the order in the file */
const byWeight = (one: SemesterEvent, other: SemesterEvent) =>
  Number(other.noLectures) - Number(one.noLectures) ||
  compare(one.startDate, other.startDate) ||
  compare(other.endDate ?? other.startDate, one.endDate ?? one.startDate);

const compare = (one: Day, other: Day) =>
  one < other ? -1 : Number(one > other);

/** The events of a week by the days that they touch */
export function eventsIn(
  monday: Day,
  semester: Semester | null,
): Record<Column, SemesterEvent[]> {
  const sorted = semester?.events.toSorted(byWeight) ?? [];
  const on = (column: Column) => {
    const day = dayIn(monday, column);
    return sorted.filter((event) =>
      touches(event, day ?? addDays(monday, 5), day ?? sundayOf(monday)),
    );
  };
  return Object.fromEntries(
    COLUMNS.map((column) => [column, on(column)]),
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

/** "other" is free only if the whole week is. */
const daysBehind = (monday: Day, column: Column) => {
  const day = dayIn(monday, column);
  return day ? [day] : [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n));
};

/** Whether the column says "Vorlesungsfrei" */
export const isFree = (
  monday: Day,
  column: Column,
  semester: Semester | null,
) =>
  !!semester &&
  daysBehind(monday, column).every((day) =>
    semester.events.some(
      (event) => event.noLectures && touches(event, day, day),
    ),
  );

export const isOutsidePeriod = (
  monday: Day,
  column: Column,
  semester: Semester | null,
) =>
  !!semester &&
  daysBehind(monday, column).every(
    (day) => day < semester.lectureStart || semester.lectureEnd < day,
  );
