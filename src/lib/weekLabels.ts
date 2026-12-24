import { addDays, differenceInCalendarWeeks } from "date-fns";
import { m } from "@/i18n";
import { shortDate } from "@/lib/subjects";

// By the calendar: on Sunday the week the app opens on reads "Next week".
export function relativeWeekLabel(weekStart: Date, now: Date): string {
  const offset = differenceInCalendarWeeks(weekStart, now, { weekStartsOn: 1 });
  if (offset === 0) return m.week_this();
  if (offset === 1) return m.week_following();
  if (offset === -1) return m.week_last();
  return offset > 0 ? m.week_in({ count: offset }) : m.week_ago({ count: -offset });
}

export function weekRangeLabel(weekStart: Date): string {
  return `${shortDate(weekStart)}–${shortDate(addDays(weekStart, 6))}`;
}
