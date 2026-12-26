import { expect, it } from "vitest";

import type { Group } from "~/lib/model/groups";
import { lesson, timetable } from "~/lib/model/testing";
import { isPartOf, isStillThere } from "./places";

const inA = (group?: Group) => ({
  timetable: "A",
  lesson: lesson("MA3", { group }),
});
const first = { category: 2, index: 1 };
const second = { category: 2, index: 2 };

it("a group holds its classes, not the other groups' nor another timetable's", () => {
  const place = { timetable: "A", group: first };
  expect(isPartOf(inA(first), place)).toBe(true);
  expect(isPartOf(inA(second), place)).toBe(false);
  expect(isPartOf(inA(), place)).toBe(false);
  expect(isPartOf({ ...inA(first), timetable: "B" }, place)).toBe(false);
  expect(isPartOf(inA(), { timetable: "A", group: undefined })).toBe(true);
});

it("a category holds the classes of all its groups", () => {
  const holds = (size: number | null) =>
    [inA(), inA(first), inA(second), inA({ category: 3, index: 1 })].map(
      (one) => isPartOf(one, { timetable: "A", size }),
    );
  expect(holds(2)).toEqual([false, true, true, false]);
  expect(holds(null)).toEqual([true, false, false, false]);
});

it("a category is gone with its last class or its timetable", () => {
  const timetables = [timetable("A", [lesson("MA3", { group: first })])];
  expect(isStillThere({ timetable: "A", size: 2 }, timetables)).toBe(true);
  expect(isStillThere({ timetable: "A", size: null }, timetables)).toBe(false);
  expect(isStillThere({ timetable: "B", size: 2 }, timetables)).toBe(false);
});
