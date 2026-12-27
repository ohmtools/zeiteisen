import { expect, test } from "vitest";

import type { Lesson } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import { eventsIn } from "~/lib/time/events";
import { gridOf } from "./grid";
import { type OpenDetails, type Page, stillOpen } from "./opened";
import { lesson, timetable } from "~/lib/model/testing";

const PAGE: Page = { view: "week", week: "2026-10-19" };

const plan = (...lessons: Lesson[]) => [timetable("BEI3", lessons)];

const shown = (timetables: Timetable[], page = PAGE) => ({
  page,
  grid: gridOf(
    timetables,
    page.view === "week"
      ? { view: "week", week: page.week, semester: null }
      : { view: "general", filter: "all" },
  ),
  events: eventsIn([], null),
});

/** The block of all classes on Monday, one of them picked */
function opened(timetables: Timetable[], picked?: number): OpenDetails {
  const meetings = shown(timetables).grid.columns.monday;
  return {
    kind: "details",
    page: PAGE,
    block: meetings[0].id,
    meetings,
    picked: picked === undefined ? null : meetings[picked],
    at: null,
  };
}

test("details stay open while their class stands in the grid", () => {
  const open = opened(plan(lesson("MA3"), lesson("PHY")), 0);
  const now = shown(plan(lesson("MA3"), lesson("ELT")));
  expect(stillOpen(open, now)?.picked?.lesson.name).toBe("MA3");
});

test("they are gone with their class, though the next one has its place", () => {
  const next = lesson("MA3", { times: "10:00-11:30" });
  const open = opened(plan(lesson("MA3"), next), 0);
  expect(stillOpen(open, shown(plan(next)))).toBeUndefined();
});

test("a class switched off takes its details along", () => {
  const [on] = plan(lesson("MA3"));
  const off = { ...on, entries: [{ ...on.entries[0], isOn: false }] };
  expect(stillOpen(opened([on], 0), shown([off]))).toBeUndefined();
});

test("of several in a block the rest stays, as a list even with one left", () => {
  const phy = lesson("PHY");
  const open = opened(plan(phy, lesson("MA3")));
  const rest = stillOpen(open, shown(plan(phy)));
  expect(rest?.meetings.map(({ lesson }) => lesson.name)).toEqual(["PHY"]);
  expect(rest?.picked).toBeNull();
  expect(stillOpen(open, shown(plan()))).toBeUndefined();
});

test("another week or view closes them, in the general view the week does not count", () => {
  const timetables = plan(lesson("MA3"));
  const open = opened(timetables, 0);
  const next = shown(timetables, { view: "week", week: "2026-10-26" });
  expect(stillOpen(open, next)).toBeUndefined();
  const general: Page = { ...PAGE, view: "general" };
  expect(stillOpen(open, shown(timetables, general))).toBeUndefined();
  const inGeneral = { ...open, page: general };
  const later = shown(timetables, { view: "general", week: "2026-10-26" });
  expect(stillOpen(inGeneral, later)).toBeDefined();
});
