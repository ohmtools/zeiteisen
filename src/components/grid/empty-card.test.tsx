import { flush } from "solid-js";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { frames, onWednesday } from "~/components/testing";
import { lesson } from "~/lib/model/testing";
import { block, open, shareOf } from "./testing";

onWednesday();

const button = (name: string) => page.getByRole("button", { name });

it("the picker opens for the profile that is empty, not for a new one", async () => {
  const app = await open(null);
  await button("Stundenplan hinzufügen").click();
  expect(app.open.popup()).toMatchObject({
    kind: "picker",
    about: { profile: "Plan A", isChange: true },
  });
});

it("a jump out of an empty week leaves the focus in the grid, before the class it leads to", async () => {
  await open([lesson("SEM", { days: ["2026-11-04"] })]);
  (button("Zur Woche ab 2.11.").element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
  flush();
  expect(document.activeElement).toBe(document.querySelector("[data-grid]"));
  await userEvent.tab();
  expect(document.activeElement).toBe(block("SEM"));
});

it.each([
  "Wintersemester 2026/27 mit Praktika",
  "Wintersemester 2026/27 mit allen Praktika und dem Blockseminar im Februar",
])(
  "the way on is whole where the grid is low, however long the name: %s",
  async (name) => {
    // As much as a phone of 320 × 568 leaves between header and bar
    await open(null, { width: 320, height: 330, name });
    await frames();
    const add = button("Stundenplan hinzufügen").element();
    expect(await shareOf(add)).toBeGreaterThan(0.99);
  },
);
