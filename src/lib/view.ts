import {
  addDays,
  areIntervalsOverlapping,
  endOfISOWeek,
  isSaturday,
  isSunday,
  parseISO,
  setHours,
  startOfDay,
  startOfISOWeek,
} from "date-fns";
import type { SemesterDates } from "@/lib/primitives/meta";
import { lectureRange } from "@/lib/primitives/occurrence";
import type { Day } from "@/lib/primitives/subject";
import { dayOf, isoDay } from "@/lib/primitives/week";

type EpochMs = number;

function weekDate(now: Date): Date {
  return isSunday(now) ? addDays(now, 1) : now;
}

export function openingWeek(now: Date): EpochMs {
  return startOfISOWeek(weekDate(now)).getTime();
}

export function calendarWeek(now: Date): EpochMs {
  return startOfISOWeek(now).getTime();
}

export function defaultView(dates: SemesterDates | null, today: Date): "general" | "week" {
  const range = lectureRange(dates);
  if (!range) return "general";
  const from = startOfDay(weekDate(today));
  const left = { start: from, end: endOfISOWeek(from) };
  return areIntervalsOverlapping(left, range, { inclusive: true }) ? "week" : "general";
}

export type Picked<T> = { value: T; until: EpochMs };

export function current<T>(picked: Picked<T> | null, now: Date): T | null {
  return picked !== null && now.getTime() < picked.until ? picked.value : null;
}

export type IsoDay = string;

export function weekPick(week: EpochMs, now: Date): Picked<IsoDay> {
  const opening = openingWeek(now);
  const back = isSunday(now) && week < opening;
  return {
    value: isoDay(new Date(week)),
    until: back ? opening : addDays(opening, 6).getTime(),
  };
}

export function shownWeek(picked: Picked<IsoDay> | null, now: Date): EpochMs {
  const week = current(picked, now);
  return week === null ? openingWeek(now) : parseISO(week).getTime();
}

const NEXT_DAY_HOUR = 19;

function phoneDate(now: Date, week: EpochMs): Date {
  if (isSunday(now)) return week === calendarWeek(now) ? now : weekDate(now);
  return now.getHours() >= NEXT_DAY_HOUR ? addDays(now, 1) : now;
}

function dayEnd(now: Date): EpochMs {
  const evening = setHours(startOfDay(now), NEXT_DAY_HOUR);
  if (now < evening) return evening.getTime();
  return (isSaturday(now) ? addDays(startOfDay(now), 1) : addDays(evening, 1)).getTime();
}

export function dayPick(value: Day, week: Picked<IsoDay> | null, now: Date): Picked<Day> {
  const picked = week !== null && shownWeek(week, now) !== openingWeek(now);
  return { value, until: picked ? week.until : dayEnd(now) };
}

export function shownDay(picked: Picked<Day> | null, now: Date, week: EpochMs): Day {
  return current(picked, now) ?? dayOf(phoneDate(now, week));
}
