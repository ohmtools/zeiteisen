/** `"2026-10-27"`: compares as text, knows no time zone */
export type Day = string;

/** What the device's wall clock says */
export interface Moment {
  day: Day;
  /** Since midnight */
  minutes: number;
}

// As UTC every day has 24 hours.
const LENGTH = 86_400_000;
const FIRST: Day = "0000-01-01";
const LAST: Day = "9999-12-31";

const numberOf = (day: Day) => Date.parse(day) / LENGTH;

const dayOf = (number: number): Day =>
  new Date(number * LENGTH).toISOString().slice(0, 10);

/** Whether a text is a day that exists, from the year 0000 to 9999 */
export function isDay(text: string) {
  // Not every browser refuses 30 February.
  const number = /^\d{4}-\d\d-\d\d$/.test(text) ? numberOf(text) : NaN;
  return !Number.isNaN(number) && dayOf(number) === text;
}

/** Stays within what a `Day` can say. */
export const addDays = (day: Day, days: number): Day =>
  dayOf(
    Math.min(Math.max(numberOf(day) + days, numberOf(FIRST)), numberOf(LAST)),
  );

/** Positive if `to` is the later one */
export const daysBetween = (from: Day, to: Day) =>
  numberOf(to) - numberOf(from);

/** Monday is 0, Sunday 6. */
export const weekdayOf = (day: Day) => (((numberOf(day) + 3) % 7) + 7) % 7;

export const mondayOf = (day: Day) => addDays(day, -weekdayOf(day));

/** ISO 8601: week 1 holds the year's first Thursday. */
export function isoWeekOf(day: Day) {
  const thursday = addDays(mondayOf(day), 3);
  return (
    Math.floor(daysBetween(`${thursday.slice(0, 4)}-01-01`, thursday) / 7) + 1
  );
}

const twoDigits = (number: number) => String(number).padStart(2, "0");

export const momentOf = (date: Date): Moment => ({
  day: [
    String(date.getFullYear()).padStart(4, "0"),
    twoDigits(date.getMonth() + 1),
    twoDigits(date.getDate()),
  ].join("-"),
  minutes: date.getHours() * 60 + date.getMinutes(),
});
