import { expect, it } from "vitest";

import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import {
  lessonAdded,
  lessonEdited,
  lessonRemoved,
  timetableIn,
  timetableRestored,
} from "./changes";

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
const profile: Profile = {
  name: "Plan A",
  isLocked: false,
  timetables: [
    { name: "Mine", origin: { kind: "local" }, rejected: [], entries: [] },
    {
      name: "BEI3",
      origin: { kind: "catalog", path: "EI/BEI3.timetable" },
      rejected: ["12345678"],
      entries: ["A", "B", "C"].map((name, i) => ({
        lesson: lesson(name),
        isOn: i !== 1,
      })),
    },
  ],
};
const B = { timetable: "BEI3", entry: { place: 1, lesson: lesson("B") } };

/** Those that are off in small letters */
const namesIn = (profile: Profile, name: string) =>
  timetableIn(profile, name)!
    .entries.map(({ lesson: { name }, isOn }) =>
      isOn ? name : name.toLowerCase(),
    )
    .join(" ");

it.each([
  ["added, at the end and on", lessonAdded("BEI3", lesson("D")), "A b C D"],
  [
    "edited, in its place with its switch",
    lessonEdited(B, lesson("D")),
    "A d C",
  ],
  ["deleted", lessonRemoved(B), "A C"],
])("%s, a class makes the timetable the user's own", (_, change, expected) => {
  const after = change(profile);
  expect(timetableIn(after, "BEI3")).toMatchObject({
    origin: { kind: "local" },
    rejected: [],
  });
  expect(namesIn(after, "BEI3")).toBe(expected);
  expect(timetableIn(after, "Mine")).toBe(timetableIn(profile, "Mine"));
});

it.each([
  ["another class stands there", { place: 0, lesson: lesson("B") }, "BEI3"],
  ["there is none so far down", { place: 3, lesson: lesson("B") }, "BEI3"],
  ["the timetable is gone", B.entry, "Gone"],
])("nothing is changed if %s", (_, entry, timetable) => {
  const found = { timetable, entry };
  expect(lessonEdited(found, lesson("D"))(profile)).toBe(profile);
  expect(lessonRemoved(found)(profile)).toBe(profile);
});

it("a deletion is undone with the timetable's origin, unless it was changed since", () => {
  const after = lessonRemoved(B)(profile);
  const undo = timetableRestored(
    timetableIn(profile, "BEI3")!,
    timetableIn(after, "BEI3")!,
  );
  expect(undo(after)).toEqual(profile);
  const elsewhere = lessonAdded("Mine", lesson("D"))(after);
  expect(namesIn(undo(elsewhere), "BEI3")).toBe("A b C");
  expect(namesIn(undo(elsewhere), "Mine")).toBe("D");

  const changed = lessonAdded("BEI3", lesson("D"))(after);
  expect(undo(changed)).toBe(changed);
  const gone = { ...after, timetables: [] };
  expect(undo(gone)).toBe(gone);
});
