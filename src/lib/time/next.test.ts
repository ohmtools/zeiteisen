import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import { nextAfter, nextTexts } from "./next";
import { say, timetablesOf } from "./testing";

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
  const next = nextAfter(monday, timetablesOf(timetables), semester);
  expect(
    next && {
      monday: next.week,
      column: next.column,
      date: next.day,
      de: nextTexts(next, say.de),
      en: nextTexts(next, say.en),
    },
  ).toEqual(expected);
});
