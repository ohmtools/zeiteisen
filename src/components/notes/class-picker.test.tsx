import { expect, it } from "vitest";
import { page } from "vitest/browser";

import { onWednesday } from "~/components/testing";
import { openNotes, withLetters } from "./testing";

onWednesday();

const button = (name: string | RegExp) => page.getByRole("button", { name });

it.each([
  [360, 740, 16, true],
  [1440, 900, 16, true],
  [360, 740, 32, false],
])(
  "at %i × %i with letters of %i px a class to choose has its date beside its name: %s",
  async (width, height, letters, isBeside) => {
    withLetters(letters);
    await openNotes("", { size: [width, height] });
    await button("Termin").click();
    await expect.element(button(/^MA3/)).toBeVisible();
    const row = button(/^MA3/).element();
    const boxOf = (words: string) => {
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      while (walker.nextNode())
        if (walker.currentNode.textContent === words) {
          const range = new Range();
          range.selectNodeContents(walker.currentNode);
          return range.getBoundingClientRect();
        }
      throw new Error(`no ${words}`);
    };
    const name = boxOf("MA3");
    const date = boxOf("Do 22.10.");
    expect(name.height).toBeLessThan(2 * letters);
    expect(boxOf("Do 08:00").height).toBeLessThan(2 * letters);
    expect(date.top < name.bottom).toBe(isBeside);
    expect(date.right).toBeLessThanOrEqual(row.getBoundingClientRect().right);
  },
);
