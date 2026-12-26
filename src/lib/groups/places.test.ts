import { expect, it } from "vitest";

import type { Group } from "~/lib/model/groups";
import { lessonIn } from "~/lib/model/stored.testing";
import { isPartOf, isStillThere } from "./places";

const lessonOf = (group?: Group) =>
  lessonIn({
    repeat: {
      type: "A",
      day: "monday",
      startTime: { hour: 8, minute: 0 },
      endTime: { hour: 9, minute: 30 },
    },
    name: "MA3",
    kind: ["Ue"],
    ...(group && { group }),
  });
const inA = (group?: Group) => ({ timetable: "A", lesson: lessonOf(group) });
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
  const timetables = [
    {
      name: "A",
      origin: { kind: "local" as const },
      rejected: [],
      entries: [{ lesson: lessonOf(first), isOn: false }],
    },
  ];
  expect(isStillThere({ timetable: "A", size: 2 }, timetables)).toBe(true);
  expect(isStillThere({ timetable: "A", size: null }, timetables)).toBe(false);
  expect(isStillThere({ timetable: "B", size: 2 }, timetables)).toBe(false);
});
