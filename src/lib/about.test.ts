import { expect, test } from "vitest";

import { type About, isStillThere } from "./about";
import { lessonIn, profileIn } from "./model/stored.testing";

const lesson = {
  name: "PHY",
  kind: ["SU"],
  repeat: {
    type: "A",
    day: "monday",
    startTime: { hour: 8, minute: 0 },
    endTime: { hour: 9, minute: 30 },
  },
};
const profile = (more: object = {}) =>
  profileIn({
    name: "Plan A",
    timetables: [
      {
        name: "BEI3",
        origin: { kind: "local" },
        subjects: { subjects: [lesson], extra: [{ enabled: true }] },
      },
    ],
    ...more,
  });
const entry = { place: 0, lesson: lessonIn(lesson) };
const about = (more: Partial<About>): About => ({ profile: "Plan A", ...more });

test("a popup is over once what it is about is gone", () => {
  const all = [profile()];
  expect(isStillThere(about({}), all)).toBe(true);
  expect(isStillThere(about({ profile: "Plan B" }), all)).toBe(false);
  expect(isStillThere(about({ timetable: "BEI3" }), all)).toBe(true);
  expect(isStillThere(about({ timetable: "BEI4" }), all)).toBe(false);
  expect(isStillThere(about({ timetable: "BEI3", entry }), all)).toBe(true);
  const other = { place: 0, lesson: lessonIn({ ...lesson, name: "MA" }) };
  expect(isStillThere(about({ timetable: "BEI3", entry: other }), all)).toBe(
    false,
  );
  expect(
    isStillThere(
      about({ timetable: "BEI3", entry: { ...entry, place: 1 } }),
      all,
    ),
  ).toBe(false);
});

test("a lock takes away only what would change the profile", () => {
  const all = [profile({ locked: true })];
  expect(isStillThere(about({}), all)).toBe(true);
  expect(isStillThere(about({ isChange: true }), all)).toBe(false);
});
