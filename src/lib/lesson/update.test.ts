import { resolveTemplate } from "@solid-primitives/i18n";
import { expect, it } from "vitest";

import type { CatalogFile } from "~/lib/model/catalog";
import { hashOf } from "~/lib/model/hash";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import late from "~/lib/texts/time-late.json";
import time from "~/lib/texts/time.json";
import type { SayLate } from "~/lib/time/say";
import { isOpenFor, lineOf, updateRefused, updateTaken } from "./update";

const PATH = "EI/BEI3.timetable";
const lesson = (name: string, rest: Partial<Lesson> = {}): Lesson => ({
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
  ...rest,
});
const fileOf = (lessons: Lesson[]): CatalogFile => ({
  path: `timetables/${PATH}`,
  kind: "timetables",
  hash: hashOf(lessons),
});
const NEWER = [lesson("MA3"), lesson("PHY")];
const profile: Profile = {
  name: "Plan A",
  isLocked: false,
  timetables: [
    {
      name: "BEI3",
      origin: { kind: "catalog", path: PATH },
      rejected: [],
      entries: [{ lesson: lesson("MA3"), isOn: false }],
    },
  ],
};

it("an update is taken once, and what stays as it is stays off", () => {
  const take = updateTaken("BEI3", fileOf(NEWER), NEWER);
  const after = take(profile);
  expect(after.timetables[0].entries.map(({ isOn }) => isOn)).toEqual([
    false,
    true,
  ]);
  expect(take(after)).toBe(after);
});

it("a refused one can be neither taken nor refused again", () => {
  const file = fileOf(NEWER);
  expect(isOpenFor(profile.timetables[0], file)).toBe(true);
  const refuse = updateRefused("BEI3", file);
  const after = refuse(profile);
  expect(after.timetables[0].entries).toBe(profile.timetables[0].entries);
  expect(isOpenFor(after.timetables[0], file)).toBe(false);
  expect(refuse(after)).toBe(after);
  expect(updateTaken("BEI3", file, NEWER)(after)).toBe(after);
});

it("a timetable that is gone changes nothing", () => {
  expect(updateTaken("MA1", fileOf(NEWER), NEWER)(profile)).toBe(profile);
});

it("a class stands in one line, its rhythm at the end", () => {
  const say: SayLate = (key, values = {}) =>
    resolveTemplate({ ...time, ...late }[key].de as string, values);
  const slot = { start: 480, end: 570, room: "KA.101", lecturer: "" };
  expect(lineOf(NEWER[0], say)).toBe("MA3:SU · Mo 08:00–09:30");
  expect(
    lineOf(
      lesson("MA3", {
        kinds: ["SU", "Ue"],
        group: { category: 2, index: 1 },
        when: { rhythm: "G1", column: "friday", ...slot },
      }),
      say,
    ),
  ).toBe("MA3:SU,Ue:2.1 · Fr 08:00–09:30 · G1");
  expect(
    lineOf(
      lesson("SEM", {
        when: { rhythm: "I", dates: [{ day: "2026-10-17", ...slot }] },
      }),
      say,
    ),
  ).toBe("SEM:SU · Sa., 17.10. 08:00–09:30");
});
