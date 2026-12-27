import type { Day, Moment } from "~/lib/days";
import type { Dated, Rhythm, SingleDate, Weekly } from "~/lib/model/lesson";
import type { SemesterEvent } from "~/lib/model/semester";
import type { Language } from "~/lib/ohmtools/language";
import { columnText, dateText, dateWithWeekday, timesText } from "./labels";
import type { SayLate } from "./say";

// What only opened things say: not in the first load.

/** Of dates that begin together the one that ends first */
export const byTime = (one: SingleDate, other: SingleDate) =>
  one.day === other.day
    ? one.start - other.start || one.end - other.end
    : one.day < other.day
      ? -1
      : 1;

/** "Mo 08:00–09:30", "4 Termine ab Sa., 24.10. 08:05–08:50" */
export function whenText(when: Weekly | Dated, say: SayLate) {
  if (when.rhythm !== "I")
    return `${columnText(when.column, say)} ${timesText(when)}`;
  const [first] = when.dates.toSorted(byTime);
  const start = `${dateWithWeekday(first.day, say)} ${timesText(first)}`;
  const count = when.dates.length;
  return count > 1 ? say("dateCountFrom", { count, start }) : start;
}

const RHYTHMS = {
  A: null,
  I: null,
  G: "repeatsEvenWeeks",
  U: "repeatsOddWeeks",
  G1: "repeatsG1",
  G2: "repeatsG2",
  U1: "repeatsU1",
  U2: "repeatsU2",
  SH1: "repeatsFirstHalf",
  SH2: "repeatsSecondHalf",
} as const satisfies Record<Rhythm, Parameters<SayLate>[0] | null>;

/** "Gerade Kalenderwochen"; every week and single dates go without a word. */
export function rhythmText(rhythm: Rhythm, say: SayLate) {
  const key = RHYTHMS[rhythm];
  return key && say(key);
}

/** The same with a word for these two */
export const rhythmName = (rhythm: Rhythm, say: SayLate) =>
  rhythmText(rhythm, say) ??
  say(rhythm === "I" ? "repeatsOnDates" : "repeatsWeekly");

/** Of a meeting in the shown week, by the device's clock */
export const isRunning = (
  { dates, start, end }: { dates: Day[]; start: number; end: number },
  { day, minutes }: Moment,
) => dates.includes(day) && start <= minutes && minutes < end;

/** "Vorlesungsfrei, Vorlesungen entfallen · Mit Umzug · 4.11." */
export function eventNote(
  { startDate, endDate = startDate, ...event }: SemesterEvent,
  language: Language,
  say: SayLate,
) {
  const dates =
    startDate === endDate
      ? dateText(startDate, say)
      : new Intl.DateTimeFormat(language, {
          day: "numeric",
          month: "numeric",
          timeZone: "UTC",
        }).formatRange(new Date(startDate), new Date(endDate));
  return [
    event.noLectures && say("noLecturesNote"),
    event.description?.[language],
    dates,
  ]
    .filter(Boolean)
    .join(" · ");
}
