import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import {
  changeBetween,
  isQuick,
  joined,
  type Moved,
  moved,
  movedLine,
} from "./moves";

const { cases } = reference<
  { before: string; after: string; from: number; to: number },
  Moved
>("notes-moves");

it.each(cases)("$name", ({ given: { before, after, from, to }, expected }) => {
  expect(moved(before, after, { from, to })).toEqual(expected);
});

const texts = ["", "\n", "a", "a\n", "\na", "a\nb", "a\n\nb", "b\nab\na"];

it("one edit makes any text out of any other", () => {
  for (const before of texts)
    for (const after of texts) {
      const { from, to, text } = changeBetween(before, after);
      expect(to).toBeGreaterThanOrEqual(from);
      expect(before.slice(0, from) + text + before.slice(to)).toBe(after);
    }
});

it("an edit is no larger than what differs", () => {
  expect(changeBetween("- [ ] a\nb", "- [x] a\nb")).toEqual({
    from: 3,
    to: 4,
    text: "x",
  });
});

it("many new lines in a long text are too much to be put in like typing", () => {
  const lines = (count: number) => "Zeile\n".repeat(count);
  expect(isQuick("x", lines(20_000))).toBe(true);
  expect(isQuick(lines(100), lines(200))).toBe(true);
  expect(isQuick(lines(100), lines(2000))).toBe(false);
});

it("never leaves the text", () => {
  for (const before of texts)
    for (const after of texts)
      for (let from = 0; from <= before.length; from++)
        for (let to = from; to <= before.length; to++) {
          const { popup, selection } = moved(before, after, { from, to });
          for (const range of [popup, selection]) {
            if (!range) continue;
            expect(range.from).toBeGreaterThanOrEqual(0);
            expect(range.to).toBeGreaterThanOrEqual(range.from);
            expect(range.to).toBeLessThanOrEqual(after.length);
          }
          if (popup)
            expect(after.slice(popup.from, popup.to)).toBe(
              before.slice(from, to),
            );
        }
});

it("what two tabs have typed is all there", () => {
  expect(joined("eins\nzwei", "eins\nzwXei", "null\neins\nzwei")).toBe(
    "null\neins\nzwXei",
  );
  expect(joined("eins\nzwei", "eins", "eins\nzwei\ndrei")).toBe("eins\ndrei");
  // What was deleted here is something else there.
  expect(joined("eins", "", "keins")).toBe("keins");
  for (const before of texts)
    for (const now of texts) {
      expect(joined(before, before, now)).toBe(now);
      expect(joined(before, now, before)).toBe(now);
      for (let at = 0; at <= before.length; at++) {
        const typed = `${before.slice(0, at)}X${before.slice(at)}`;
        const all = joined(before, typed, now);
        expect(all.replace("X", "")).toBe(now);
        expect(all).toHaveLength(now.length + 1);
      }
    }
});

it.each([
  ["it stays", "a\nb\na", 2, "a\nb\na", 2],
  ["lines come above", "a\nb\na", 2, "c\nc\na\nb\na", 4],
  ["above and below, and no other says the same", "a\nb", 1, "c\na\nb\nd", 2],
  ["above and below, and another says the same", "a\nb\na", 2, "c\na\nb\na\nd"],
  ["it has gone on", "a\nb", 1, "a\nb c"],
  ["it is gone, another says the same", "a\nb\na", 2, "a\nb"],
] as const)(
  "finds a line again: %s",
  (_, before, line, after, now?: number) => {
    expect(movedLine(before, after, line)).toBe(now);
  },
);
