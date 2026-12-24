import {
  addDays,
  differenceInCalendarWeeks,
  getISOWeek,
  isAfter,
  isWithinInterval,
  parseISO,
  startOfISOWeek,
} from "date-fns";
import type { GlobalEvent, SemesterDates } from "./meta";
import { Day, minutesOf, type Repeat, type Slot, type WeeklyRepeatType } from "./subject";

export const DAYS: readonly Day[] = Object.values(Day);

function beginsIn(year: number): Date[] {
  return [new Date(year, 2, 15), new Date(year, 9, 1)];
}

// The university's own count (user decision): a week belongs to the semester of the last 01.10. or
// 15.03. on or before its Sunday, whatever the dates file says. The UI shows the cycle code, never
// this number.
export function semesterBegin(weekStart: Date): Date {
  const sunday = addDays(startOfISOWeek(weekStart), 6);
  const past = [sunday.getFullYear() - 1, sunday.getFullYear()]
    .flatMap(beginsIn)
    .filter((d) => !isAfter(d, sunday));
  return past[past.length - 1];
}

export function semesterWeek(weekStart: Date): number {
  const begin = semesterBegin(weekStart);
  return differenceInCalendarWeeks(weekStart, startOfISOWeek(begin), { weekStartsOn: 1 }) + 1;
}

// What G and U go by (user decision), not the university's count.
export function isoWeek(weekStart: Date): number {
  return getISOWeek(weekStart);
}

const mod = (n: number, d: number) => ((n % d) + d) % d;

export type CycleCode = "U1" | "G1" | "U2" | "G2";

export function cycleCode(weekStart: Date): CycleCode {
  const codes = ["U1", "G1", "U2", "G2"] as const;
  return codes[mod(semesterWeek(weekStart) - 1, 4)];
}

export function repeatMatches(type: WeeklyRepeatType, weekStart: Date): boolean {
  switch (type) {
    case "A":
    case "SH1":
    case "SH2":
      return true;
    case "G":
      return mod(isoWeek(weekStart), 2) === 0;
    case "U":
      return mod(isoWeek(weekStart), 2) === 1;
    case "G1":
    case "G2":
    case "U1":
    case "U2":
      return cycleCode(weekStart) === type;
  }
}

export function isUnclearRepeat(repeat: Repeat): boolean {
  return repeat.type === "SH1" || repeat.type === "SH2";
}

// Not date-fns' `format`: its formatter and locale would add to the first load.
export function isoDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayOf(date: Date): Day {
  return DAYS[Math.min((date.getDay() + 6) % 7, 5)];
}

export type WeekEvents = {
  events: Record<Day, GlobalEvent[]>;
  noLectures: Set<Day>;
  outsidePeriod: Set<Day>;
};

export function eventsForWeek(dates: SemesterDates | null, weekStart: Date): WeekEvents {
  const events = Object.fromEntries(DAYS.map((day) => [day, []])) as unknown as Record<
    Day,
    GlobalEvent[]
  >;
  const blockedDays = new Array<boolean>(7).fill(false);
  const outsideDays = new Array<boolean>(7).fill(false);

  if (dates) {
    const period = { start: parseISO(dates.lectureStart), end: parseISO(dates.lectureEnd) };
    for (let i = 0; i < 7; i++) {
      outsideDays[i] = !(
        period.start <= period.end && isWithinInterval(addDays(weekStart, i), period)
      );
    }
  }

  for (const event of dates?.events ?? []) {
    const interval = {
      start: parseISO(event.startDate),
      end: parseISO(event.endDate ?? event.startDate),
    };
    if (interval.end < interval.start) continue;
    for (let i = 0; i < 7; i++) {
      if (!isWithinInterval(addDays(weekStart, i), interval)) continue;
      const day = dayOf(addDays(weekStart, i));
      if (!events[day].includes(event)) events[day].push(event);
      if (event.noLectures) blockedDays[i] = true;
    }
  }

  const noLectures = new Set<Day>();
  blockedDays.slice(0, 5).forEach((blocked, i) => blocked && noLectures.add(DAYS[i]));
  if (blockedDays.every(Boolean)) noLectures.add(Day.other);

  const outsidePeriod = new Set<Day>();
  outsideDays.slice(0, 5).forEach((outside, i) => outside && outsidePeriod.add(DAYS[i]));
  if (outsideDays.every(Boolean)) outsidePeriod.add(Day.other);

  return { events, noLectures, outsidePeriod };
}

export type Meeting = Slot & { day: Day; date: string | null };

export function compareMeetings(a: Meeting, b: Meeting): number {
  return (
    DAYS.indexOf(a.day) - DAYS.indexOf(b.day) ||
    (a.date ?? "").localeCompare(b.date ?? "") ||
    minutesOf(a.startTime) - minutesOf(b.startTime) ||
    minutesOf(a.endTime) - minutesOf(b.endTime)
  );
}

function dayOfIso(date: string): Day {
  return dayOf(parseISO(date));
}

export function meetingsOf(repeat: Repeat): Meeting[] {
  if (repeat.type === "I") {
    return repeat.dates.map(({ date, ...slot }) => ({ ...slot, day: dayOfIso(date), date }));
  }
  const { professor, location, startTime, endTime, day } = repeat;
  return [{ professor, location, startTime, endTime, day, date: null }];
}

export function generalColumn(repeat: Repeat): Day {
  if (repeat.type === "I" || isUnclearRepeat(repeat)) return Day.other;
  return repeat.day;
}

// The one filter for the week view and the export.
export function meetingsInWeek(repeat: Repeat, weekStart: Date, events: WeekEvents): Meeting[] {
  if (repeat.type === "I") {
    const first = isoDay(weekStart);
    const last = isoDay(addDays(weekStart, 6));
    return meetingsOf(repeat).filter(({ date }) => date !== null && date >= first && date <= last);
  }
  if (
    !repeatMatches(repeat.type, weekStart) ||
    events.noLectures.has(repeat.day) ||
    events.outsidePeriod.has(repeat.day)
  ) {
    return [];
  }
  return meetingsOf(repeat).map((meeting) => ({
    ...meeting,
    date: meeting.day === Day.other ? null : isoDay(addDays(weekStart, DAYS.indexOf(meeting.day))),
  }));
}
