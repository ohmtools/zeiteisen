import { expect, it } from "vitest";

import type { Profile } from "~/lib/model/profile";
import { pressed } from "~/lib/groups/picks";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { timetableIn } from "~/lib/profiles/timetables";
import {
  lessonAdded,
  lessonEdited,
  lessonRemoved,
  timetableRestored,
} from "./changes";

const PLAN = profile("Plan A", [
  timetable("Mine", []),
  timetable("BEI3", [], {
    origin: { kind: "catalog", path: "EI/BEI3.timetable" },
    rejected: ["12345678"],
    entries: ["A", "B", "C"].map((name, i) => ({
      lesson: lesson(name),
      isOn: i !== 1,
    })),
  }),
]);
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
  const after = change(PLAN);
  expect(timetableIn(after, "BEI3")).toMatchObject({
    origin: { kind: "local" },
    rejected: [],
  });
  expect(namesIn(after, "BEI3")).toBe(expected);
  expect(timetableIn(after, "Mine")).toBe(timetableIn(PLAN, "Mine"));
});

it.each([
  ["another class stands there", { place: 0, lesson: lesson("B") }, "BEI3"],
  ["there is none so far down", { place: 3, lesson: lesson("B") }, "BEI3"],
  ["the timetable is gone", B.entry, "Gone"],
])("nothing is changed if %s", (_, entry, timetable) => {
  const found = { timetable, entry };
  expect(lessonEdited(found, lesson("D"))(PLAN)).toBe(PLAN);
  expect(lessonRemoved(found)(PLAN)).toBe(PLAN);
});

it("a deletion is undone with the timetable's origin, unless it was changed since", () => {
  const after = lessonRemoved(B)(PLAN);
  const undo = timetableRestored(
    timetableIn(PLAN, "BEI3")!,
    timetableIn(after, "BEI3")!,
  );
  expect(undo(after)).toEqual(PLAN);
  const elsewhere = lessonAdded("Mine", lesson("D"))(after);
  expect(namesIn(undo(elsewhere), "BEI3")).toBe("A b C");
  expect(namesIn(undo(elsewhere), "Mine")).toBe("D");

  const changed = lessonAdded("BEI3", lesson("D"))(after);
  expect(undo(changed)).toBe(changed);
  const gone = { ...after, timetables: [] };
  expect(undo(gone)).toBe(gone);
});

it("a class that goes into another group takes nothing along that is remembered of its old one", () => {
  const [a, b, c, d] = ["2.1", "2.1", "3.1", "3.1"].map((group, i) =>
    lesson("ABCD"[i], { group }),
  );
  const picked = [a, b, c, d].map((lesson, i) => ({ lesson, isOn: i === 0 }));
  const plan = profile("Plan A", [
    timetable("T", [], { entries: pressed(picked, a.group) }),
  ]);
  const edited = (given: Parameters<typeof lesson>[1]) =>
    lessonEdited(
      { timetable: "T", entry: { place: 0, lesson: a } },
      lesson("A", given),
    )(plan).timetables[0].entries;
  const on = (entries: typeof picked) => entries.map(({ isOn }) => isOn);

  const moved = edited({ group: "3.1" });
  expect(on(pressed(moved, c.group))).toEqual([true, false, true, true]);
  const stayed = edited({ group: "2.1", room: "KA.1" });
  expect(on(pressed(stayed, a.group))).toEqual([true, false, false, false]);
});
