import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { blocksOf } from "./lanes";
import { clockText } from "~/lib/time/labels";
import { minutesOf } from "~/lib/time/testing";

type Class = [name: string, from: string, to: string];

const meetingsOf = (classes: Class[]) =>
  classes.map(([name, from, to]) => ({
    name,
    start: minutesOf(from),
    end: minutesOf(to),
  }));

const { cases } = reference<{ classes: Class[]; width: number }, object[]>(
  "time-columns",
);

describe("side by side", () => {
  it.each(cases)("$name", ({ given: { classes, width }, expected }) =>
    expect(
      blocksOf(meetingsOf(classes), width).map(
        ({ meetings, lane, lanes, start, end }) =>
          meetings.length > 1
            ? {
                classes: meetings.map(({ name }) => name),
                lane,
                lanes,
                from: clockText(start),
                to: clockText(end),
              }
            : { class: meetings[0].name, lane, lanes },
      ),
    ).toEqual(expected),
  );

  it.each(cases)(
    "$name: each class once, no two over each other, no lane too narrow",
    ({ given: { classes, width } }) => {
      const meetings = meetingsOf(classes);
      const blocks = blocksOf(meetings, width);
      expect(new Set(blocks.flatMap(({ meetings }) => meetings))).toEqual(
        new Set(meetings),
      );
      expect(blocks.flatMap(({ meetings }) => meetings)).toHaveLength(
        meetings.length,
      );
      for (const block of blocks) {
        expect(block.lane).toBeLessThan(block.lanes);
        if (block.lanes > 1)
          expect(width / block.lanes).toBeGreaterThanOrEqual(48);
      }
      const boxes = blocks.map(({ start, end, lane, lanes }) => ({
        top: start,
        bottom: Math.max(end, start + 15),
        left: lane / lanes,
        right: (lane + 1) / lanes - 1e-9,
      }));
      boxes.forEach((one, i) =>
        boxes.slice(i + 1).forEach((other) => {
          const isApart =
            one.bottom <= other.top ||
            other.bottom <= one.top ||
            one.right <= other.left ||
            other.right <= one.left;
          expect(isApart).toBe(true);
        }),
      );
    },
  );

  it("leaves the order of the given meetings alone", () => {
    const meetings = meetingsOf([
      ["B", "10:00", "11:00"],
      ["A", "08:00", "09:00"],
    ]);
    blocksOf(meetings, 200);
    expect(meetings.map(({ name }) => name)).toEqual(["B", "A"]);
  });
});

it("no lane is under 48 px where the text is small", () => {
  const span = { start: 600, end: 690 };
  expect(blocksOf([span, span, span], 100, 12)).toHaveLength(2);
});
