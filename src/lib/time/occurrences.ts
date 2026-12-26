import { type Day, isoWeekOf, weekAround } from "~/lib/days";
import {
  type Column,
  COLUMNS,
  type Dated,
  type Slot,
  type Weekly,
  type WeeklyRhythm,
} from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import { columnsOutside, freeColumns } from "./events";
import { codeOf } from "./weeks";

/** All that decides which classes meet: computed once, then each class only compares text. */
export interface Week {
  /** Monday to Sunday */
  days: Day[];
  rhythms: WeeklyRhythm[];
  /** Days with lectures; without semester dates all */
  columns: Column[];
}

export function weekOf(monday: Day, semester: Semester | null): Week {
  const days = weekAround(monday);
  const off = [
    ...freeColumns(days, semester),
    ...columnsOutside(days, semester),
  ];
  return {
    days,
    // When the halves of a semester begin nobody says.
    rhythms: [
      "A",
      isoWeekOf(monday) % 2 === 0 ? "G" : "U",
      codeOf(days),
      "SH1",
      "SH2",
    ],
    columns: COLUMNS.filter((column) => !off.includes(column)),
  };
}

export interface Occurrence extends Slot {
  column: Column;
  /** None for a weekly class on "other" */
  day: Day | null;
}

/** When a class meets in a week: a single date does so on days without lectures, too. */
export function occurrencesIn(
  { days, rhythms, columns }: Week,
  when: Weekly | Dated,
): Occurrence[] {
  if (when.rhythm === "I")
    return when.dates.flatMap((date) => {
      const weekday = days.indexOf(date.day);
      return weekday < 0
        ? []
        : [{ ...date, column: COLUMNS[Math.min(weekday, 5)] }];
    });
  const { rhythm, ...slot } = when;
  const { column } = slot;
  return rhythms.includes(rhythm) && columns.includes(column)
    ? [
        {
          ...slot,
          day: column === "other" ? null : days[COLUMNS.indexOf(column)],
        },
      ]
    : [];
}
