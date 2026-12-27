import type { Column } from "~/lib/model/lesson";
import { type Block, endOf, lengthOf, type Span } from "./lanes";

/** The hours of the grid: 08:00 to 19:00 */
export const HOURS: Span = { start: 8 * 60, end: 19 * 60 };

/** Where a class stands: under "other" also with times outside the hours */
export const columnOf = (slot: Span & { column: Column }): Column =>
  slot.start >= HOURS.start && slot.end <= HOURS.end ? slot.column : "other";

const LENGTH = HOURS.end - HOURS.start;

export const HOUR_COUNT = LENGTH / 60;

/** How far down the hours a time stands, from 0 to 1 */
export const shareOf = (minutes: number) => (minutes - HOURS.start) / LENGTH;

const part = (share: number, px: number) =>
  `calc(${+(share * 100).toFixed(4)}% + ${px}px)`;

/** Where a block stands in its column, as CSS: a gap of 2 px between any two */
export function placeOf(block: Omit<Block<Span>, "meetings">) {
  const { lane, lanes } = block;
  return {
    top: part(shareOf(block.start), 1),
    height: part(lengthOf(block) / LENGTH, -2),
    left: part(lane / lanes, lane === 0 ? 2 : 1),
    right: part((lanes - lane - 1) / lanes, lane === lanes - 1 ? 2 : 1),
  };
}

/** How much of the hours the shortest blocks stick out below 19:00 */
export const overhang = (spans: Span[]) =>
  Math.max(0, ...spans.map((span) => endOf(span) - HOURS.end)) / LENGTH;

/** How far down the hours the line of now stands */
export const nowLine = (minutes: number) =>
  minutes < HOURS.start || minutes > HOURS.end ? null : shareOf(minutes);

/**
 * The least height of an hour in px: three lines of the shortest class stay whole, on a low screen two.
 * `rem`: the text size of the page in px
 */
export function hourHeight(
  shortest: number | null,
  { rem, isShort }: { rem: number; isShort: boolean },
) {
  const least = 1.5 * rem;
  if (shortest === null) return least;
  const lines = isShort ? 2 : 3;
  return Math.max(least, (((lines + 0.5) * rem + 4) * 60) / shortest);
}

/** How many lines of text fit into a block, at least one: `hour` is the height of an hour in px. */
export const linesIn = (minutes: number, hour: number, rem: number) =>
  // At the least height of an hour the lines fit to the pixel, rounding must not lose one.
  Math.max(1, Math.floor(((minutes / 60) * hour - 0.5 * rem - 4) / rem + 0.01));
