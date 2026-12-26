import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { hourHeight, linesIn, nowLine, placeOf } from "./places";
import { minutesOf } from "~/lib/time/testing";

it.each(
  reference<
    { lane: number; lanes: number; from: string; to: string },
    Record<string, { percent: number; px: number }>
  >("time-places").cases,
)("$name", ({ given: { from, to, ...lanes }, expected }) => {
  const place = placeOf({
    ...lanes,
    start: minutesOf(from),
    end: minutesOf(to),
  });
  expect(Object.keys(place)).toEqual(Object.keys(expected));
  for (const [side, text] of Object.entries(place)) {
    const [, percent, px] = /^calc\((.+)% \+ (.+)px\)$/.exec(text)!;
    expect(Number(percent)).toBeCloseTo(expected[side].percent, 3);
    expect(Number(px)).toBe(expected[side].px);
  }
});

it.each(reference<{ now: string }, number | null>("time-now").cases)(
  "the line of now at $name",
  ({ given, expected }) => expect(nowLine(minutesOf(given.now))).toBe(expected),
);

it.each(
  reference<{ shortest: number | null; rem: number; short: boolean }, number>(
    "time-hour-height",
  ).cases,
)("$name", ({ given: { shortest, rem, short }, expected }) =>
  expect(hourHeight(shortest, { rem, isShort: short })).toBeCloseTo(
    expected,
    3,
  ),
);

it.each(
  reference<{ minutes: number; hour: number; rem: number }, number>(
    "time-lines",
  ).cases,
)("$name", ({ given: { minutes, hour, rem }, expected }) =>
  expect(linesIn(minutes, hour, rem)).toBe(expected),
);
