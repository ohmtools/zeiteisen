import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { inEveryZone } from "~/lib/time/testing";
import { firstPeriod, periodOf, type Period, wrongWithPeriod } from "./period";

const { cases } = reference<{ today: Day }, Period>("time-span");

inEveryZone(() =>
  it.each(cases)("$name and four months", ({ given: { today }, expected }) =>
    expect(firstPeriod(today)).toEqual(expected),
  ),
);

describe("a period that is asked for", () => {
  it.each<[Day, Day, string | undefined]>([
    ["2026-10-21", "2027-02-21", undefined],
    ["2026-10-21", "2026-10-21", undefined],
    ["2000-01-01", "2099-12-31", undefined],
    ["2026-10-21", "2026-10-20", "endBeforeStart"],
    ["", "2026-10-21", "incomplete"],
    ["2026-10-21", "", "incomplete"],
    ["2026-10-21", "0002-10-21", "incomplete"],
    ["2026-10-21", "0202-10-21", "incomplete"],
    ["1999-12-31", "2026-10-21", "incomplete"],
    ["2026-10-21", "2100-01-01", "incomplete"],
    ["2026-10-21", "12027-01-01", "incomplete"],
  ])("from %j to %j: %s", (from, to, wrong) =>
    expect(wrongWithPeriod({ from, to })).toBe(wrong),
  );
});

it("does not cover two thousand years for a mistyped year in the semester dates", () => {
  const semester = {
    year: 2026,
    lectureStart: "0026-10-01",
    lectureEnd: "2027-01-22",
    events: [],
  };
  expect(periodOf(semester, []).from >= "2000-01-01").toBe(true);
});
