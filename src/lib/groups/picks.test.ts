import { expect, it } from "vitest";

import { lesson } from "~/lib/model/testing";
import { remembering } from "./memory";
import { subjectKey } from "./keys";
import { onlyIn, pressed } from "./picks";

// Whole rows of presses are in `lib/profiles/steps.test.ts`.

const MA3 = lesson("MA3", { group: "2.1" });
const { group } = MA3;
const isOn = (entries: { isOn: boolean }[]) => entries.map((one) => one.isOn);

it("of two classes that are the same, the one that was on comes back", () => {
  const both = [false, true].map((isOn) => ({ lesson: MA3, isOn }));
  const off = pressed(both, group);
  expect(isOn(off)).toEqual([false, false]);
  expect(isOn(pressed(off, group))).toEqual([false, true]);

  const readAnew = off.map(({ isOn }) => ({ lesson: { ...MA3 }, isOn }));
  expect(isOn(pressed(remembering(readAnew, off), group))).toEqual([
    false,
    true,
  ]);
});

it("“only this one” leaves the subject's classes without a group as they are", () => {
  const lessons = ["", "", "2.1", "2.2"].map((group) => lesson("X", { group }));
  const entries = lessons.map((lesson, i) => ({ lesson, isOn: i !== 1 }));
  const [, , picked] = lessons;
  expect(isOn(onlyIn(entries, subjectKey(picked), picked.group))).toEqual([
    true,
    false,
    true,
    false,
  ]);
});
