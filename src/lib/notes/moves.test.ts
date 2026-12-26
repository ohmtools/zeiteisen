import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { type Moved, moved } from "./moves";

const { cases } = reference<
  { before: string; after: string; from: number; to: number },
  Moved
>("notes-moves");

it.each(cases)("$name", ({ given: { before, after, from, to }, expected }) => {
  expect(moved(before, after, { from, to })).toEqual(expected);
});

it("never leaves the text", () => {
  const texts = ["", "\n", "a", "a\n", "\na", "a\nb", "a\n\nb", "b\nab\na"];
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
