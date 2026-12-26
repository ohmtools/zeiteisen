import { flush } from "solid-js";
import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { onWednesday } from "~/components/testing";
import { lesson } from "~/lib/model/testing";
import { block, open } from "./testing";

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
