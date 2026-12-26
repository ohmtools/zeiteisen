import { expect, it } from "vitest";

import type { Lesson } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import { withEdited, withLesson, withoutLesson } from "./changes";

const lesson = (name: string): Lesson => ({
  name,
  kinds: ["SU"],
  isOnDemand: false,
  when: {
    rhythm: "A",
    column: "monday",
    start: 480,
    end: 570,
    room: "",
    lecturer: "",
  },
});
const timetable: Timetable = {
  name: "BEI3",
  origin: { kind: "catalog", path: "EI/BEI3.timetable" },
  rejected: ["12345678"],
  entries: ["A", "B", "C"].map((name, i) => ({
    lesson: lesson(name),
    isOn: i !== 1,
  })),
};

it.each([
  ["added, at the end and on", withLesson(timetable, lesson("D")), "A b C D"],
  [
    "edited, in its place with its switch",
    withEdited(timetable, 1, lesson("D")),
    "A d C",
  ],
  ["deleted", withoutLesson(timetable, 1), "A C"],
])("%s, a lesson makes the timetable the user's own", (_, after, expected) => {
  const { entries, ...rest } = after;
  expect(rest).toEqual({
    name: "BEI3",
    origin: { kind: "local" },
    rejected: [],
  });
  expect(
    entries
      .map(({ lesson: { name }, isOn }) => (isOn ? name : name.toLowerCase()))
      .join(" "),
  ).toBe(expected);
});
