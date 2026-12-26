import type { Lesson } from "~/lib/model/lesson";
import type { DateFields, LessonForm, Problem, SlotFields } from "./form";

// The reference values were written before the names of today.

interface StoredSlot {
  start: string;
  end: string;
  location: string;
  professor: string;
}
export type StoredDate = StoredSlot & { date: string };

export interface StoredForm {
  name: string;
  kinds: Lesson["kinds"];
  degreeProgram: string;
  group: string;
  repeat: LessonForm["rhythm"];
  day: LessonForm["column"];
  weekly: StoredSlot;
  dates: StoredDate[];
  note: string;
  onDemand: boolean;
}

export const slotIn = ({
  start,
  end,
  location,
  professor,
}: StoredSlot): SlotFields => ({
  start,
  end,
  room: location,
  lecturer: professor,
});

export const dateIn = ({ date, ...slot }: StoredDate): DateFields => ({
  day: date,
  ...slotIn(slot),
});

export const rowsIn = (rows: { weekly: StoredSlot; dates: StoredDate[] }) => ({
  weekly: slotIn(rows.weekly),
  dates: rows.dates.map(dateIn),
});

export const formIn = ({
  repeat,
  day,
  onDemand,
  weekly,
  dates,
  ...rest
}: StoredForm): LessonForm => ({
  ...rest,
  ...rowsIn({ weekly, dates }),
  rhythm: repeat,
  column: day,
  isOnDemand: onDemand,
});

const NAMES: [string, Problem][] = [
  ["name", "nameMissing"],
  ["kinds", "kindMissing"],
  ["group", "groupInvalid"],
  ["dates", "dateMissing"],
  ["date", "dateInvalid"],
  ["time", "timesInvalid"],
  ["quote", "apostropheRefused"],
];

/** The names of what is wrong, in the order of the values */
export const namesOf = (problems: Partial<Record<string, Problem>> = {}) =>
  NAMES.filter(([, problem]) => Object.values(problems).includes(problem)).map(
    ([name]) => name,
  );
