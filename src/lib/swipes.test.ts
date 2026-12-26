import { expect, it } from "vitest";

import { reference } from "../../test/reference";
import { daysBetween } from "./days";
import type { Column } from "./model/lesson";
import { type Direction, type Point, stepFrom, swipeFrom } from "./swipes";
import type { View } from "./time/opening";

it.each(reference<{ points: Point[] }, Direction | null>("grid-swipes").cases)(
  "$name",
  ({ given: { points }, expected }) => {
    const [first, ...rest] = points;
    const swipe = swipeFrom(first);
    for (const point of rest) swipe.moveTo(point);
    expect(swipe.end()).toBe(expected);
  },
);

it("is over where the finger was seen last, however long it stays", () => {
  const swipe = swipeFrom([200, 400]);
  expect(swipe.end()).toBeNull();
  swipe.moveTo([120, 400]);
  expect(swipe.end()).toBe("next");
  swipe.moveTo([199, 400]);
  expect(swipe.end()).toBeNull();
});

const WEEK = "2026-12-28";

it.each(
  reference<
    { day: Column; view: View; direction: Direction },
    { day: Column; weeks: number } | null
  >("grid-steps").cases,
)("$name", ({ given: { day, view, direction }, expected }) => {
  const step = stepFrom({ column: day, week: WEEK }, direction, view);
  expect(
    step && { day: step.column, weeks: daysBetween(WEEK, step.week) / 7 },
  ).toEqual(expected);
});
