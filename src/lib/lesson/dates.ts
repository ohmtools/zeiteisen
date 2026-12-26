import { addDays, type Day } from "~/lib/days";
import { type DateFields, isUsableDay, type LessonForm } from "./form";

type Rows = Pick<LessonForm, "weekly" | "dates">;

/** A new date has what the last one has, the first what stands in the weekly fields. */
const copied = ({ weekly, dates }: Rows, day: Day): DateFields => ({
  ...(dates.at(-1) ?? weekly),
  day,
});

/** What the button adds: today, then always a week later */
export function nextDate(rows: Rows, today: Day): DateFields {
  const last = rows.dates.at(-1);
  if (!last) return copied(rows, today);
  return copied(rows, addDays(isUsableDay(last.day) ? last.day : today, 7));
}

/** The days a calendar can show */
export const daysOf = (dates: DateFields[]): Day[] => [
  ...new Set(dates.map(({ day }) => day).filter(isUsableDay)),
];

/** The dates once exactly these days are picked in the calendar. A mistyped one stays, to be put right. */
export function withDays(rows: Rows, picked: Day[]): DateFields[] {
  const there = daysOf(rows.dates);
  const mistyped = rows.dates.filter(({ day }) => day && !isUsableDay(day));
  const kept = rows.dates.filter(({ day }) => picked.includes(day));
  const added = [...new Set(picked)]
    .filter((day) => !there.includes(day))
    .map((day) => copied(rows, day));
  return [
    ...mistyped,
    ...[...kept, ...added].sort((a, b) => a.day.localeCompare(b.day)),
  ];
}
