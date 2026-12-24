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
import { DAYS, dayOf, isoDay } from "@/lib/primitives/week";

// A number, so what depends on a week is not computed again on every tick of
// `useNow`.
type EpochMs = number;

// Sunday belongs to the week ahead (user decision).
function weekDate(now: Date): Date {
  return isSunday(now) ? addDays(now, 1) : now;
}

export function openingWeek(now: Date): EpochMs {
  return startOfISOWeek(weekDate(now)).getTime();
}

export function calendarWeek(now: Date): EpochMs {
  return startOfISOWeek(now).getTime();
}

// The week inside the lecture period, General otherwise (user decision).
export function defaultView(dates: SemesterDates | null, today: Date): "general" | "week" {
  const range = lectureRange(dates);
  if (!range) return "general";
  const from = startOfDay(weekDate(today));
  const left = { start: from, end: endOfISOWeek(from) };
  return areIntervalsOverlapping(left, range, { inclusive: true }) ? "week" : "general";
}

// `until` the grid would move on by itself, as a fresh start would.
export type Picked<T> = { value: T; until: EpochMs };

export function current<T>(picked: Picked<T> | null, now: Date): T | null {
  return picked !== null && now.getTime() < picked.until ? picked.value : null;
}

export type IsoDay = string;

// `since`: when the user left the week the app opens on.
export type WeekPick = Picked<IsoDay> & { since: EpochMs };

export function weekPick(week: EpochMs, now: Date, before: WeekPick | null = null): WeekPick {
  const opening = openingWeek(now);
  const back = isSunday(now) && week < opening;
  return {
    since: before && isElsewhere(before, now) ? before.since : now.getTime(),
    value: isoDay(new Date(week)),
    until: back ? opening : addDays(opening, 6).getTime(),
  };
}

export function shownWeek(picked: Picked<IsoDay> | null, now: Date): EpochMs {
  const week = current(picked, now);
  return week === null ? openingWeek(now) : parseISO(week).getTime();
}

function isElsewhere(picked: Picked<IsoDay> | null, now: Date): boolean {
  return shownWeek(picked, now) !== openingWeek(now);
}

// User decision: from then on the phone shows the next day.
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
  return { value, until: week && isElsewhere(week, now) ? week.until : dayEnd(now) };
}

export function shownDay(picked: Picked<Day> | null, now: Date, week: EpochMs): Day {
  return current(picked, now) ?? dayOf(phoneDate(now, week));
}

// The clock moves the day on in the week the app opens on, never in one the user went to.
export function phoneDay(picked: Picked<Day> | null, week: WeekPick | null, now: Date): Day {
  const clock = week && isElsewhere(week, now) ? new Date(week.since) : now;
  return current(picked, now) ?? shownDay(null, clock, shownWeek(week, now));
}

export function todayIn(week: EpochMs, now: Date): Day | null {
  const today = dayOf(now);
  return week === calendarWeek(now) && today !== "other" ? today : null;
}

// `day`: the one a phone shows, `null` where the whole week is on screen.
export function isAtToday(week: EpochMs, day: Day | null, now: Date): boolean {
  return week === shownWeek(null, now) && (day === null || day === shownDay(null, now, week));
}

export type PickedPlace = { week: WeekPick | null; day: Picked<Day> | null };

// The day picked before goes along, bound to the new week.
export function placeInWeek(
  week: Date,
  day: Day | undefined,
  before: PickedPlace,
  now: Date,
): PickedPlace {
  const picked = weekPick(week.getTime(), now, before.week);
  const value = day ?? current(before.day, now);
  return { week: picked, day: value === null ? before.day : dayPick(value, picked, now) };
}

// The general view's tab comes second, so it slides in as after every week.
const AFTER_EVERY_WEEK = Number.MAX_SAFE_INTEGER / 2;

// Which way the grid slides: a page with a higher number comes in from the right.
export function slidePage(week: Date | null, day: Day | null): number {
  const base = week ? week.getTime() : AFTER_EVERY_WEEK;
  return day === null ? base : base + DAYS.indexOf(day);
}
