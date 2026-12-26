import { expect, it } from "vitest";

import { lesson } from "~/lib/model/testing";
import { remembering } from "./memory";
import { pressed } from "./picks";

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
