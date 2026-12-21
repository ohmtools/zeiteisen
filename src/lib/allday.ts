import type { Day } from "@/lib/primitives/subject";
import type { GlobalEvent } from "@/lib/primitives/meta";
import { DAYS } from "@/lib/primitives/week";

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
