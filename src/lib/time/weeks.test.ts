import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { type Day, isoWeekOf, mondayOf } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import {
  codeOf,
  columnOf,
  dayIn,
  semesterBeginOf,
  semesterWeekOf,
} from "./weeks";
import { inEveryZone } from "./testing";

interface Week {
  calendarWeek: number;
  semesterBegin: Day;
  semesterWeek: number;
  code: string;
}
const weeks = reference<{ monday: Day }, Week & { meets: string[] }>(
  "time-weeks",
).cases;
const dates = reference<{ date: Day }, Week & { monday: Day; day: Column }>(
  "time-dates",
).cases;

const numbersOf = (monday: Day): Week => ({
  calendarWeek: isoWeekOf(monday),
  semesterBegin: semesterBeginOf(monday),
  semesterWeek: semesterWeekOf(monday),
  code: codeOf(monday),
});

inEveryZone(() => {
  it("counts the weeks of the calendar and of the university", () =>
    expect(
      weeks.map(({ given: { monday } }) => ({ monday, ...numbersOf(monday) })),
    ).toEqual(
      weeks.map(({ given: { monday }, expected: { meets: _, ...week } }) => ({
        monday,
        ...week,
      })),
    ));

  it("knows week and column of a day", () =>
    expect(
      dates.map(({ given: { date } }) => {
        const monday = mondayOf(date);
        return { monday, day: columnOf(date), ...numbersOf(monday) };
      }),
    ).toEqual(dates.map(({ expected }) => expected)));
});

it("has a day for each column but “Sonstige”", () => {
  expect(dayIn("2026-10-26", "friday")).toBe("2026-10-30");
  expect(dayIn("2026-10-26", "other")).toBeNull();
});
