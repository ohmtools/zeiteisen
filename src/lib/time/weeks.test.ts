import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { type Day, isoWeekOf, mondayOf, weekAround } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import {
  codeOf,
  columnOf,
  daysIn,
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

function numbersOf(monday: Day): Week {
  const days = weekAround(monday);
  return {
    calendarWeek: isoWeekOf(monday),
    semesterBegin: semesterBeginOf(days[6]),
    semesterWeek: semesterWeekOf(days),
    code: codeOf(days),
  };
}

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

it("shows one day in a column, the weekend in “Sonstige”", () => {
  const days = weekAround("2026-10-28");
  expect(daysIn(days, "friday")).toEqual(["2026-10-30"]);
  expect(daysIn(days, "other")).toEqual(["2026-10-31", "2026-11-01"]);
});
