import { type Day, isoWeekOf } from "~/lib/days";
import {
  type Column,
  COLUMNS,
  type Dated,
  type Slot,
  type Weekly,
  type WeeklyRhythm,
} from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import { isFree, isOutsidePeriod } from "./events";
import { codeOf, columnOf, dayIn, sundayOf } from "./weeks";

/** What decides whether a weekly class meets */
export interface Week {
  monday: Day;
  rhythms: WeeklyRhythm[];
  /** Days with lectures; without semester dates all */
  columns: Column[];
}

export function weekOf(monday: Day, semester: Semester | null): Week {
  const isEven = isoWeekOf(monday) % 2 === 0;
  return {
    monday,
    // When the halves of a semester begin nobody says.
    rhythms: ["A", isEven ? "G" : "U", codeOf(monday), "SH1", "SH2"],
    columns: COLUMNS.filter(
      (column) =>
        !isFree(monday, column, semester) &&
        !isOutsidePeriod(monday, column, semester),
    ),
  };
}

export interface Occurrence extends Slot {
  column: Column;
  /** None for a weekly class on "other" */
  day: Day | null;
}

/** When a class meets in a week: a single date does so on days without lectures, too. */
export function occurrencesIn(
  { monday, rhythms, columns }: Week,
  when: Weekly | Dated,
): Occurrence[] {
  if (when.rhythm === "I") {
    const sunday = sundayOf(monday);
    return when.dates
      .filter(({ day }) => monday <= day && day <= sunday)
      .map((date) => ({ ...date, column: columnOf(date.day) }));
  }
  const { rhythm, ...slot } = when;
  return rhythms.includes(rhythm) && columns.includes(slot.column)
    ? [{ ...slot, day: dayIn(monday, slot.column) }]
    : [];
}
