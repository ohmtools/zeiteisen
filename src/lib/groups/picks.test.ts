import { expect, it } from "vitest";

import { lessonIn } from "~/lib/model/stored.testing";
import { remembering } from "./memory";
import { pressed } from "./picks";

// Whole rows of presses are in `lib/profiles/steps.test.ts`.

const lesson = lessonIn({
  repeat: {
    type: "A",
    day: "monday",
    startTime: { hour: 8, minute: 0 },
    endTime: { hour: 9, minute: 30 },
  },
  name: "MA3",
  kind: ["Ue"],
  group: { category: 2, index: 1 },
});
const { group } = lesson;
const isOn = (entries: { isOn: boolean }[]) => entries.map((one) => one.isOn);

it("of two classes that are the same, the one that was on comes back", () => {
  const both = [false, true].map((isOn) => ({ lesson, isOn }));
  const off = pressed(both, group);
  expect(isOn(off)).toEqual([false, false]);
  expect(isOn(pressed(off, group))).toEqual([false, true]);

  const readAnew = off.map(({ isOn }) => ({ lesson: { ...lesson }, isOn }));
  expect(isOn(pressed(remembering(readAnew, off), group))).toEqual([
    false,
    true,
  ]);
});
