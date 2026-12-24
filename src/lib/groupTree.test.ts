import { describe, expect, it } from "vitest";
import { m } from "@/i18n";
import {
  classLine,
  focusKey,
  focusKeysAfterEdit,
  keptOfTimetable,
  onlyGroup,
  partialText,
  rowProblem,
  rowsFound,
  subjectRows,
  usedAndRest,
  withToggled,
} from "@/lib/groupTree";
import { keptPrefix, type Kept } from "@/lib/groupToggle";
import { dated, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import type { Group } from "@/lib/primitives/group";
import type { Subject } from "@/lib/primitives/subject";
import { categoriesOf } from "@/lib/primitives/tree";
import { dateLabel, dayName } from "@/lib/subjects";

const group = (index: number): Group => ({ category: 2, index });
const exercise = (name: string, index: number, patch: Partial<Subject> = {}) =>
  subject(name, { kind: ["Ue"], group: group(index), ...patch });

const PLAN = timetable("BEI3", [
  exercise("PHY", 1),
  exercise("MA3", 1),
  exercise("MA3", 1, { repeat: weekly("friday") }),
  exercise("MA3", 2),
]);
const [SECOND] = categoriesOf(PLAN.subjects);
const ROWS = subjectRows(SECOND, PLAN.subjects);
const switchedOn = (...on: number[]) =>
  PLAN.subjects.withMappedExtra((_, i) => ({ enabled: on.includes(i) }));

describe("a category's subjects", () => {
  it("are one row each, by name, with the classes of every group", () => {
    expect(ROWS.map(({ name, kinds }) => `${name} ${kinds}`)).toEqual(["MA3 Ue", "PHY Ue"]);
    expect(ROWS[0].groups.map(({ indexes }) => indexes)).toEqual([[1, 2], [3]]);
  });

  it("are found by name and kind, whatever the case", () => {
    const names = (query: string) => rowsFound(ROWS, query).map((row) => row.name);
    expect(names(" ma3 ")).toEqual(["MA3"]);
    expect(names("ue")).toEqual(["MA3", "PHY"]);
    expect(names("")).toEqual(["MA3", "PHY"]);
    expect(names("ma3 pr")).toEqual([]);
  });

  it("use a group while one of its classes is on, and should use exactly one", () => {
    const state = (...on: number[]) => {
      const { used, rest } = usedAndRest(ROWS[0], switchedOn(...on));
      return [used.length, rest.length, rowProblem(used)];
    };
    expect(state(2)).toEqual([1, 1, null]);
    expect(state(1, 3)).toEqual([2, 0, m.tree_subject_multi()]);
    expect(state(0)).toEqual([0, 2, m.tree_subject_none()]);
  });

  it("take one group alone, whose own pick stays", () => {
    const [first, second] = ROWS[0].groups;
    expect(onlyGroup(ROWS[0], first, switchedOn(1, 3))).toEqual({ off: [3], on: [] });
    expect(onlyGroup(ROWS[0], second, switchedOn(1))).toEqual({ off: [1, 2], on: [3] });
  });
});

it("a partly picked group is named, a full or an empty one is not", () => {
  expect(partialText(SECOND, switchedOn(1, 3))).toBe(m.tree_partial({ groups: "2.1" }));
  expect(partialText(SECOND, switchedOn(0, 1, 2))).toBeNull();
});

describe("the remembered picks", () => {
  const pick: Kept = [{ index: 1, subject: PLAN.subjects.getSubject(1) }];
  const key = (profile: string, name: string) => `${keptPrefix(profile, name)}2.1`;
  const kept = new Map([
    [key("Plan A", "BEI3"), pick],
    [key("Plan B", "BEI3"), pick],
  ]);

  it("are those of one timetable of one profile", () => {
    expect(keptOfTimetable(kept, "Plan A", "BEI3")).toEqual(new Map([["2.1", pick]]));
    expect(keptOfTimetable(kept, "Plan A", "BEI4").size).toBe(0);
  });

  it("change with a toggle, the others stay", () => {
    const toggle = {
      indexes: [],
      enabled: true,
      kept: new Map([
        ["2.1", null],
        ["2.2", pick],
      ]),
    };
    const next = withToggled(kept, "Plan A", "BEI3", toggle);
    expect(keptOfTimetable(next, "Plan A", "BEI3")).toEqual(new Map([["2.2", pick]]));
    expect(keptOfTimetable(next, "Plan B", "BEI3")).toEqual(new Map([["2.1", pick]]));
    expect(kept.size).toBe(2);
  });
});

describe("the focus after the editor", () => {
  const ma3 = focusKey.subject(PLAN.subjects.getSubject(3));

  it("goes back to the class's button, else to its subject, renamed or not", () => {
    const renamed = { ...PLAN, subjects: PLAN.subjects.withSubject(3, exercise("MA4", 2)) };
    expect(focusKeysAfterEdit(PLAN, 3, [renamed])).toEqual([
      focusKey.edit(3),
      focusKey.subject(exercise("MA4", 2)),
      ma3,
    ]);
  });

  it("goes to the subject when the class is gone, or its timetable", () => {
    const shorter = { ...PLAN, subjects: PLAN.subjects.withRemoved(3) };
    expect(focusKeysAfterEdit(PLAN, 3, [shorter])).toEqual([ma3]);
    expect(focusKeysAfterEdit(PLAN, 3, [])).toEqual([ma3]);
  });
});

describe("classLine", () => {
  it("says day, start, rhythm and room, without what is missing", () => {
    const line = (repeat: Subject["repeat"]) => classLine(subject("MA3", { repeat }));
    const monday = dayName("monday");
    expect(line(weekly("monday", "G", { location: "KA.101" }))).toBe(
      `${monday} 08:00 · ${m.rhythm_even()} · KA.101`,
    );
    expect(line(weekly("monday"))).toBe(`${monday} 08:00`);
  });

  it("says how many dates there are from when on", () => {
    const repeat = dated("2026-11-04", "2026-10-21");
    const start = `${dateLabel("2026-10-21")} 08:00`;
    expect(classLine(subject("SEM", { repeat }))).toBe(m.slot_dates_from({ count: 2, start }));
  });
});
