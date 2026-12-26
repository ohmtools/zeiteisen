import { expect, it } from "vitest";

import { reference } from "../../test/reference";
import { indexOfTimetables } from "./catalog/testing";
import { lessonsIn } from "./catalog/timetables";
import { hashOf } from "./model/hash";
import { storedTimetable, type Timetable } from "./model/profile";
import { profileIn } from "./model/stored.testing";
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

const timetableIn = (stored: unknown) =>
  profileIn({ name: "P", timetables: [stored] }).timetables[0];
/** As JSON, which leaves out what is `undefined` */
const stored = (timetable: Timetable | undefined) =>
  timetable ? JSON.parse(JSON.stringify(storedTimetable(timetable))) : null;

it.each(reference<Given, Expected>("model-updates").cases)(
  "$name",
  ({ given: { catalog, ...given }, expected }) => {
    const timetable = timetableIn(given.timetable);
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
