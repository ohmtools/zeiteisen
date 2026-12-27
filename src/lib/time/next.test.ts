import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import { nextAfter, nextTexts } from "./next";
import { lesson, timetable, timetablesIn } from "~/lib/model/testing";
import { sayTime } from "~/lib/testing";

type Texts = { text: string; button: string };

it.each(
  reference<
    { timetables: unknown; semester: Semester | null; monday: Day },
    {
      monday: Day;
      column: Column;
      date: Day | null;
      de: Texts;
      en: Texts;
    } | null
  >("time-next").cases,
)("$name", ({ given: { timetables, semester, monday }, expected }) => {
  const next = nextAfter(monday, timetablesIn(timetables), semester);
  expect(
    next && {
      monday: next.week,
      column: next.column,
      date: next.day,
      de: nextTexts(next, sayTime.de),
      en: nextTexts(next, sayTime.en),
    },
  ).toEqual(expected);
});

it("finds a class on the last day there is", () => {
  const day = "9999-12-31";
  const time = {
    startTime: { hour: 8, minute: 0 },
    endTime: { hour: 9, minute: 30 },
  };
  const subject = {
    name: "END",
    kind: ["SU"],
    repeat: { type: "I", dates: [{ date: day, ...time }] },
  };
  const timetables = timetablesIn([
    {
      name: "T",
      origin: { kind: "local" },
      subjects: { subjects: [subject], extra: [{ enabled: true }] },
    },
  ]);
  expect(nextAfter("2026-10-19", timetables, null)).toEqual({
    week: "9999-12-27",
    column: "friday",
    day,
  });
});

it("does not count the weeks up to semester dates with a mistyped year", () => {
  const semester: Semester = {
    year: 2026,
    lectureStart: "9026-10-01",
    lectureEnd: "9027-01-29",
    events: [],
  };
  const began = performance.now();
  nextAfter("2026-10-19", [timetable("T", [lesson("PHY")])], semester);
  expect(performance.now() - began).toBeLessThan(1000);
});
