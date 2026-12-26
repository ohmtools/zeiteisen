import { addDays, type Day } from "./days";
import { type Column, COLUMNS } from "./model/lesson";
import type { View } from "./time/opening";

export type Direction = "next" | "previous";

/** In CSS px of the window */
export type Point = readonly [x: number, y: number];

/** So far a finger only trembles. */
const TREMBLING = 10;
/** As far to the side has it to have gone at its end, */
const WIDE_ENOUGH = 50;
/** and that much further than up or down. */
const FLAT_ENOUGH = 1.5;

/** One finger on the grid. Its first real move decides: up or down it scrolls, however it goes on. */
export function swipeFrom([startX, startY]: Point) {
  let isSideways: boolean | undefined;
  let [x, y] = [0, 0];
  return {
    moveTo(to: Point) {
      [x, y] = [to[0] - startX, to[1] - startY];
      if (Math.max(Math.abs(x), Math.abs(y)) > TREMBLING)
        isSideways ??= Math.abs(x) >= Math.abs(y);
    },
    /** Where the grid goes as the finger leaves it now */
    end(): Direction | null {
      const isSwipe =
        isSideways &&
        Math.abs(x) >= WIDE_ENOUGH &&
        Math.abs(x) >= FLAT_ENOUGH * Math.abs(y);
      if (!isSwipe) return null;
      return x < 0 ? "next" : "previous";
    },
  };
}

/** One day further on a phone, over "Sonstige" into another week. `null`: the end of "Allgemein" */
export function stepFrom(
  { column, week }: { column: Column; week: Day },
  direction: Direction,
  view: View,
): { column: Column; week: Day } | null {
  const isNext = direction === "next";
  const next = COLUMNS[COLUMNS.indexOf(column) + (isNext ? 1 : -1)];
  if (next) return { column: next, week };
  if (view === "general") return null;
  return isNext
    ? { column: "monday", week: addDays(week, 7) }
    : { column: "other", week: addDays(week, -7) };
}
