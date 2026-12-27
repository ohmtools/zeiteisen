/** `"2026-10-27"`: compares as text, knows no time zone */
export type Day = string;

/** What the device's wall clock says */
export interface Moment {
  day: Day;
  /** Since midnight */
  minutes: number;
}

/**
 * Whether a text is a day that exists, from the year 0000 to 9999. Without Temporal: every stored date
 * is checked before the first picture, and where Temporal is a polyfill it is slow.
 */
export function isDay(text: string) {
  const date = new Date(/^\d{4}-\d\d-\d\d$/.test(text) ? text : NaN);
  // Not every browser refuses 30 February.
  return !Number.isNaN(+date) && date.toISOString().startsWith(text);
}

/** Outside of these a year is mistyped, as the year 26 is: the weeks since would be counted. */
export const FIRST_DAY: Day = "2000-01-01";
export const LAST_DAY: Day = "2099-12-31";

export const isUsableDay = (text: string): text is Day =>
  isDay(text) && FIRST_DAY <= text && text <= LAST_DAY;

const dateOf = (day: Day) => Temporal.PlainDate.from(day);

export const addDays = (day: Day, days: number): Day =>
  dateOf(day).add({ days }).toString();

/** The same day of a later month, or the last one of a shorter month */
export const addMonths = (day: Day, months: number): Day =>
  dateOf(day).add({ months }).toString();

/** Positive if `to` is the later one */
export const daysBetween = (from: Day, to: Day) => dateOf(from).until(to).days;

/** Monday is 1, Sunday 7. */
export const weekdayOf = (day: Day) => dateOf(day).dayOfWeek;

/** Monday to Sunday of the week that a day lies in */
export function weekAround(day: Day): Day[] {
  const date = dateOf(day);
  return [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
    date.add({ days: weekday - date.dayOfWeek }).toString(),
  );
}

export function mondayOf(day: Day): Day {
  const date = dateOf(day);
  return date.subtract({ days: date.dayOfWeek - 1 }).toString();
}

/** ISO 8601: week 1 holds the year's first Thursday. */
export const isoWeekOf = (day: Day) => dateOf(day).weekOfYear!;

/** Without Temporal: where that is what does not come, a backup can still be saved. */
export function momentNow(): Moment {
  const now = new Date();
  const [month, date] = [now.getMonth() + 1, now.getDate()].map((part) =>
    String(part).padStart(2, "0"),
  );
  return {
    day: `${now.getFullYear()}-${month}-${date}`,
    minutes: now.getHours() * 60 + now.getMinutes(),
  };
}
