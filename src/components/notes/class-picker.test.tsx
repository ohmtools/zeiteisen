import { expect, it } from "vitest";
import { page } from "vitest/browser";

import { onWednesday } from "~/components/testing";
import { lesson } from "~/lib/model/testing";
import { openNotes, planOf, withLetters } from "./testing";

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

it("with letters of 32 px on a phone the class whose dates are shown is named in one line", async () => {
  withLetters(32);
  await openNotes("", { size: [360, 740] });
  await button("Termin").click();
  await button(/^Weitere Termine von/).click();
  await expect.element(button("Alle wählen")).toBeVisible();
  const name = page
    .getByRole("dialog", { name: "Termin verknüpfen" })
    .getByText("MA3", { exact: true });
  expect(name.element().getBoundingClientRect().height).toBeLessThan(64);
});

it("the times of a class that is held twice a day are as large as the smallest text", async () => {
  const twice = ["08:00-09:30", "14:00-15:30"].map((times) =>
    lesson("MA3", { column: "thursday", times }),
  );
  await openNotes("", { profiles: [planOf("Plan A", ...twice)] });
  await button("Termin").click();
  await button(/^Weitere Termine von/)
    .first()
    .click();
  const time = button(/^Do 29\.10\. 14:00/).getByText("14:00");
  await expect.element(time).toBeVisible();
  const size = parseFloat(getComputedStyle(time.element()).fontSize);
  expect(size).toBeGreaterThanOrEqual(12);
});
