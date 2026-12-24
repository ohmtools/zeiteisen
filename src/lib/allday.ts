import { parseISO } from "date-fns";
import { getLocale, localized, m } from "@/i18n";
import type { Day } from "@/lib/primitives/subject";
import type { GlobalEvent } from "@/lib/primitives/meta";
import { DAYS } from "@/lib/primitives/week";
import { dayName } from "@/lib/subjects";

export type AllDaySegment = {
  from: number;
  to: number;
  events: GlobalEvent[];
};

function ordered(events: readonly GlobalEvent[]): GlobalEvent[] {
  return [...events].sort(
    (a, b) =>
      Number(b.noLectures) - Number(a.noLectures) ||
      a.startDate.localeCompare(b.startDate) ||
      (b.endDate ?? b.startDate).localeCompare(a.endDate ?? a.startDate),
  );
}

function same(a: readonly GlobalEvent[], b: readonly GlobalEvent[]): boolean {
  return a.length === b.length && a.every((event, i) => event === b[i]);
}

export function allDaySegments(
  events: Record<Day, GlobalEvent[]>,
  days: readonly Day[] = DAYS,
): AllDaySegment[] {
  const segments: AllDaySegment[] = [];
  for (const day of days) {
    const here = ordered(events[day]);
    if (here.length === 0) continue;
    const i = DAYS.indexOf(day);
    const last = segments.at(-1);
    if (last && last.to === i - 1 && same(last.events, here)) last.to = i;
    else segments.push({ from: i, to: i, events: here });
  }
  return segments;
}

export function allDayTitle({ from, to }: AllDaySegment): string {
  const days = DAYS.slice(from, to + 1).map(dayName);
  return m.grid_allday_title({ days: days.join(", ") });
}

function eventRange({ startDate, endDate }: GlobalEvent): string {
  const format = new Intl.DateTimeFormat(getLocale(), { day: "numeric", month: "numeric" });
  const start = parseISO(startDate);
  if (!endDate || endDate === startDate) return format.format(start);
  return format.formatRange(start, parseISO(endDate));
}

export function eventNote(event: GlobalEvent): string {
  return [
    ...(event.noLectures ? [m.grid_no_lectures_note()] : []),
    ...(event.description ? [localized(event.description)] : []),
    eventRange(event),
  ].join(" · ");
}
