import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { type Column, WEEKLY_RHYTHMS } from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import { whenIn } from "~/lib/model/testing";
import { clockText } from "./labels";
import { type Occurrence, occurrencesIn, weekOf } from "./occurrences";

type Time = { hour: number; minute: number };
const minutesOf = ({ hour, minute }: Time) => hour * 60 + minute;

it("knows which rhythms meet in a week", () => {
  const { cases } = reference<{ monday: Day }, { meets: string[] }>(
    "time-weeks",
  );
  const order = WEEKLY_RHYTHMS as readonly string[];
  const sorted = (rhythms: string[]) =>
    rhythms.toSorted((a, b) => order.indexOf(a) - order.indexOf(b));
  expect(
    cases.map(({ given }) => sorted(weekOf(given.monday, null).rhythms)),
  ).toEqual(cases.map(({ expected }) => sorted(expected.meets)));
});

describe("what meets in one week", () => {
  const { cases } = reference<
    { repeat: unknown; semester: Semester | null; monday: Day },
    {
      professor: string;
      location: string;
      startTime: Time;
      endTime: Time;
      day: Column;
      date: Day | null;
    }[]
  >("time-meetings");

  // Dates are put in order when they are read.
  const inOrder = (found: Occurrence[]) =>
    found.toSorted((a, b) =>
      `${a.day}${clockText(a.start)}` < `${b.day}${clockText(b.start)}`
        ? -1
        : 1,
    );

  it.each(cases)("$name", ({ given: { repeat, semester, monday }, expected }) =>
    expect(
      inOrder(occurrencesIn(weekOf(monday, semester), whenIn(repeat))),
    ).toEqual(
      inOrder(
        expected.map(
          ({ professor, location, startTime, endTime, day, date }) => ({
            lecturer: professor,
            room: location,
            start: minutesOf(startTime),
            end: minutesOf(endTime),
            column: day,
            day: date,
          }),
        ),
      ),
    ),
  );
});
