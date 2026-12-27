import { expect, it } from "vitest";

import { reference } from "../../test/reference";
import { indexOfTimetables } from "./catalog/testing";
import { lessonsIn } from "./catalog/timetables";
import { hashOf } from "./model/hash";
import { storedTimetable, type Timetable } from "./model/profile";
import { pressed } from "./groups/picks";
import { lesson, timetable, timetablesIn } from "./model/testing";
import { refusing, updated, updateFor } from "./updates";

interface Given {
  timetable: unknown;
  catalog: { path: string; listed: string; answers: unknown } | null;
}
interface Expected {
  offered: boolean;
  taken?: unknown;
  refused?: unknown;
}

/** As JSON, which leaves out what is `undefined` */
const stored = (timetable: Timetable | undefined) =>
  timetable ? JSON.parse(JSON.stringify(storedTimetable(timetable))) : null;

it.each(reference<Given, Expected>("model-updates").cases)(
  "$name",
  ({ given: { catalog, ...given }, expected }) => {
    const [timetable] = timetablesIn([given.timetable]);
    const hash = hashOf(timetable.entries.map(({ lesson }) => lesson));
    const index =
      catalog && indexOfTimetables({ [catalog.path]: catalog.listed });
    const file = updateFor(timetable, hash, index);
    expect(!!file).toBe(expected.offered);
    if (!file) return;
    const lessons = lessonsIn(catalog!.answers, file);
    expect(stored(lessons && updated(timetable, lessons))).toEqual(
      expected.taken,
    );
    const refused = refusing(timetable, file);
    expect(stored(refused)).toEqual(expected.refused);
    expect(updateFor(refused, hash, index)).toBeUndefined();
  },
);

it("an update keeps what is remembered of a group, unless one of its classes is changed", () => {
  const [a, b] = [true, false].map((isOn, i) => ({
    lesson: lesson("AB"[i], { group: "2.1" }),
    isOn,
  }));
  const { group } = a.lesson;
  const off = timetable("T", [], { entries: pressed([a, b], group) });
  const after = updated(off, [lesson("New"), b.lesson, a.lesson]);
  expect(pressed(after.entries, group).map(({ isOn }) => isOn)).toEqual([
    true,
    false,
    true,
  ]);
});

it("an update that only stores an umlaut in two parts leaves a class off", () => {
  const off = timetable("T", [], {
    entries: [{ lesson: lesson("Übung"), isOn: false }],
  });
  const now = lesson("Übung".normalize("NFD"));
  expect(updated(off, [now]).entries).toEqual([{ lesson: now, isOn: false }]);
});
