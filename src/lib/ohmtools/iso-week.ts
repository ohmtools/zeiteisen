// ohmtools/design: solid/src/lib/ohmtools/iso-week.ts (copied by `ohmtools-design add`, do not edit)
import { addDays, daysBetween, startOfWeek } from "@ui-sdk/core/date";

/** The number of the week a date like `2026-12-10` lies in (ISO 8601): week 1 holds the first Thursday */
export function isoWeek(date: string) {
  const thursday = addDays(startOfWeek(date, 1), 3);
  return (
    Math.floor(daysBetween(`${thursday.slice(0, 4)}-01-01`, thursday) / 7) + 1
  );
}
