import { expect, test } from "vitest";

import type { Timetable } from "~/lib/model/profile";
import { emptyBecause } from "./empty";
import { type Filter, gridOf } from "./grid";
import { lesson, timetable } from "~/lib/model/testing";

const inWeek = (...timetables: Timetable[]) =>
  emptyBecause(
    { timetables },
    {
      view: "week",
      grid: gridOf(timetables, {
        view: "week",
        week: "2026-10-19",
        semester: null,
      }),
    },
  );

const inGeneral = (filter: Filter, ...timetables: Timetable[]) =>
  emptyBecause(
    { timetables },
    { view: "general", grid: gridOf(timetables, { view: "general", filter }) },
  );

const off = (one: Timetable): Timetable => ({
  ...one,
  entries: one.entries.map((entry) => ({ ...entry, isOn: false })),
});

test("a profile without timetables is empty in both views", () => {
  expect(inWeek()).toBe("profile");
  expect(inGeneral("all")).toBe("profile");
});

test("every class switched off is the reason in both views", () => {
  const plan = off(timetable("BEI3", [lesson("MA3"), lesson("PHY")]));
  expect(inWeek(plan)).toBe("allOff");
  expect(inGeneral("all", plan)).toBe("allOff");
});

test("one class is enough, in whichever timetable", () => {
  const plans = [
    off(timetable("BEI3", [lesson("MA3")])),
    timetable("BEI4", [lesson("RT")]),
  ];
  expect(inWeek(...plans)).toBeNull();
});

test("a week in which none meets is empty, a filter that hides all is not", () => {
  const later = timetable("BEI3", [lesson("SEM", { days: ["2026-11-12"] })]);
  expect(inWeek(later)).toBe("week");
  const even = timetable("BEI3", [lesson("MA3", { rhythm: "G" })]);
  expect(inGeneral("odd", even)).toBeNull();
});

test("a timetable without a single class says nothing of switches", () => {
  expect(inWeek(timetable("BEI3", []))).toBe("week");
  expect(inGeneral("all", timetable("BEI3", []))).toBeNull();
});
