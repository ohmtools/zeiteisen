import * as polyfill from "temporal-polyfill";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reference } from "../../test/reference";
import {
  addDays,
  daysBetween,
  isDay,
  isoWeekOf,
  momentNow,
  mondayOf,
  weekAround,
  weekdayOf,
} from "./days";
import { inEveryZone, setZone } from "./time/testing";

const dates = reference<
  { date: string },
  { monday: string; calendarWeek: number }
>("time-dates").cases;
const weeks = reference<{ monday: string }, { calendarWeek: number }>(
  "time-weeks",
).cases;

// Browsers without Temporal load the polyfill.
describe.each([
  ["the browser's Temporal", Temporal],
  ["the polyfill", polyfill.Temporal as unknown as typeof Temporal],
])("with %s", (_, own) => {
  beforeEach(() => void vi.stubGlobal("Temporal", own));
  afterEach(() => void vi.unstubAllGlobals());

  inEveryZone(() => {
    it("knows each day's Monday and calendar week", () => {
      expect(
        dates.map(({ given: { date } }) => ({
          monday: mondayOf(date),
          calendarWeek: isoWeekOf(date),
        })),
      ).toEqual(
        dates.map(({ expected: { monday, calendarWeek } }) => ({
          monday,
          calendarWeek,
        })),
      );
      expect(weeks.map(({ given }) => isoWeekOf(given.monday))).toEqual(
        weeks.map(({ expected }) => expected.calendarWeek),
      );
    });

    it("counts over the ends of summer time, months and years", () => {
      expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
      expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
      expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
      expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
      expect(addDays("0026-10-01", 7)).toBe("0026-10-08");
      expect(daysBetween("2026-10-19", "2027-10-19")).toBe(365);
      expect(daysBetween("2026-10-26", "2026-10-24")).toBe(-2);
    });
  });

  it("counts the days of the week from Monday", () => {
    expect(
      ["2026-10-19", "2026-10-24", "2026-10-25", "1969-12-31"].map(weekdayOf),
    ).toEqual([1, 6, 7, 3]);
    for (const day of ["2026-10-26", "2026-10-29", "2026-11-01"])
      expect(weekAround(day)).toEqual([
        "2026-10-26",
        "2026-10-27",
        "2026-10-28",
        "2026-10-29",
        "2026-10-30",
        "2026-10-31",
        "2026-11-01",
      ]);
  });
});

it("goes by the wall clock of the device", () => {
  const before = process.env.TZ;
  vi.useFakeTimers({ now: new Date("2026-10-25T03:05:59Z") });
  setZone("Europe/Berlin");
  expect(momentNow()).toEqual({ day: "2026-10-25", minutes: 245 });
  setZone("America/New_York");
  expect(momentNow()).toEqual({ day: "2026-10-24", minutes: 1385 });
  setZone(before);
  vi.useRealTimers();
});

describe("isDay", () => {
  it.each([
    "2026-10-27",
    "2024-02-29",
    "2000-02-29",
    "0000-01-01",
    "9999-12-31",
  ])("%s is one", (text) => expect(isDay(text)).toBe(true));
  it.each([
    "",
    "2026-02-29",
    "1900-02-29",
    "2026-02-30",
    "2026-04-31",
    "2026-13-01",
    "2026-00-10",
    "2026-10-00",
    "2026-1-05",
    " 2026-10-27",
    "2026-10-27\n",
    "2026-10-27T00:00:00Z",
    "+002026-10-27",
    "27.10.2026",
  ])("%j is none", (text) => expect(isDay(text)).toBe(false));
});
