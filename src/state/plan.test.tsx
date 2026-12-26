import { createEffect, createRoot, createSignal, flush } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Moment } from "~/lib/days";
import type { Lesson } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { createPlan } from "./plan";

const SEMESTER: Semester = {
  year: 2026,
  lectureStart: "2026-10-01",
  lectureEnd: "2027-01-22",
  events: [],
};

const lesson = (name: string, rhythm: "A" | "G" | "U"): Lesson => ({
  name,
  kinds: ["SU"],
  isOnDemand: false,
  when: {
    rhythm,
    column: "monday",
    start: 480,
    end: 570,
    room: "",
    lecturer: "",
  },
});

const TIMETABLES: Timetable[] = [
  {
    name: "BEI3",
    origin: { kind: "local" },
    rejected: [],
    entries: [lesson("MA3", "A"), lesson("ODD", "U"), lesson("EVEN", "G")].map(
      (lesson) => ({ lesson, isOn: true }),
    ),
  },
];

let dispose = () => {};
afterEach(() => dispose());

/** A Wednesday morning in calendar week 43 */
function open(start: { now?: Moment; semester?: Semester | null } = {}) {
  return createRoot((end) => {
    dispose = end;
    const [now, setNow] = createSignal<Moment>(
      start.now ?? { day: "2026-10-21", minutes: 600 },
    );
    const [semester, setSemester] = createSignal(
      start.semester === undefined ? SEMESTER : start.semester,
    );
    const plan = createPlan({ now, semester, timetables: () => TIMETABLES });
    const drawn = vi.fn();
    createEffect(plan.grid, () => void drawn());
    flush();
    const after =
      <Args extends unknown[]>(act: (...args: Args) => unknown) =>
      (...args: Args) => {
        act(...args);
        flush();
      };
    return {
      ...plan,
      goTo: after(plan.goTo),
      goToToday: after(plan.goToToday),
      setFilter: after(plan.setFilter),
      setNow: after(setNow),
      setSemester: after(setSemester),
      drawn,
    };
  });
}

const names = ({ grid }: ReturnType<typeof open>) =>
  grid().columns.monday.map(({ lesson }) => lesson.name);

describe("the view", () => {
  it("is the week in the lecture period, and no later date switches it", () => {
    const plan = open();
    expect(plan.view()).toBe("week");
    plan.setSemester({ ...SEMESTER, lectureEnd: "2026-10-02" });
    plan.setNow({ day: "2027-03-01", minutes: 600 });
    plan.setSemester(null);
    expect(plan.view()).toBe("week");
  });

  it("goes by the first dates, also when they come after the start", () => {
    const plan = open({ semester: null });
    expect(plan.view()).toBe("general");
    plan.setNow({ day: "2026-10-21", minutes: 601 });
    plan.setSemester(SEMESTER);
    expect(plan.view()).toBe("week");
  });

  it("stays the one picked when the first dates come", () => {
    const plan = open({ semester: null });
    plan.goTo({ view: "general" });
    plan.setSemester(SEMESTER);
    expect(plan.view()).toBe("general");
  });
});

it("shows what meets in the week, or all that the filter leaves", () => {
  const plan = open();
  expect(names(plan)).toEqual(["MA3", "ODD"]);
  expect(plan.today()).toBe("wednesday");
  plan.goTo({ week: "2026-10-26" });
  expect(names(plan)).toEqual(["MA3", "EVEN"]);
  expect(plan.today()).toBeNull();
  plan.goToToday();
  plan.goTo({ view: "general" });
  expect(names(plan)).toEqual(["MA3", "ODD", "EVEN"]);
  expect(plan.today()).toBeNull();
  plan.setFilter("even");
  expect(names(plan)).toEqual(["MA3", "EVEN"]);
  plan.goTo({ view: "week" });
  plan.goTo({ view: "general" });
  expect(plan.filter()).toBe("even");
});

it("knows the days, events and free columns of the week, none in the general view", () => {
  const holiday = {
    title: { de: "Feiertag", en: "Holiday" },
    startDate: "2026-10-27",
    noLectures: true,
  };
  const plan = open({ semester: { ...SEMESTER, events: [holiday] } });
  expect(plan.days()).toHaveLength(7);
  expect([plan.days()[0], plan.days()[6]]).toEqual([
    "2026-10-19",
    "2026-10-25",
  ]);
  expect([plan.events().tuesday, plan.free()]).toEqual([[], []]);
  plan.goTo({ week: "2026-10-26" });
  expect(plan.days()[0]).toBe("2026-10-26");
  expect(plan.events()).toMatchObject({ monday: [], tuesday: [holiday] });
  expect(plan.free()).toEqual(["tuesday"]);
  plan.goTo({ view: "general" });
  expect([plan.events().tuesday, plan.free()]).toEqual([[], []]);
});

it("goes to a week with a day, and back to where it opens", () => {
  const plan = open();
  expect(plan.isMoved(true)).toBe(false);
  plan.goTo({ column: "monday" });
  expect([plan.isMoved(true), plan.isMoved(false)]).toEqual([true, false]);
  plan.goTo({ week: "2026-10-26" });
  expect([plan.week(), plan.column()]).toEqual(["2026-10-26", "monday"]);
  expect(plan.isMoved(false)).toBe(true);
  plan.goToToday();
  expect([plan.week(), plan.column()]).toEqual(["2026-10-19", "wednesday"]);
  expect(plan.isMoved(true)).toBe(false);
});

it("moves on with the clock, and builds nothing anew before it does", () => {
  const plan = open();
  plan.setNow({ day: "2026-10-21", minutes: 601 });
  plan.setNow({ day: "2026-10-21", minutes: 1140 });
  expect(plan.column()).toBe("thursday");
  expect(plan.drawn).toHaveBeenCalledTimes(1);
  plan.setNow({ day: "2026-10-25", minutes: 0 });
  expect([plan.week(), plan.column()]).toEqual(["2026-10-26", "monday"]);
  expect(plan.drawn).toHaveBeenCalledTimes(2);
});
