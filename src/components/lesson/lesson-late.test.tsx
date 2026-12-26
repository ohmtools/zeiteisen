import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { lesson, profile, timetable } from "~/lib/model/testing";
import { renderDialogs, seenBy } from "./testing";

const form = vi.hoisted(() => Promise.withResolvers<void>());
vi.mock(
  import("~/components/ohmtools/popup-dialog-parts"),
  async (original) => {
    await form.promise;
    return original();
  },
);

it("the question waits for the form behind it, and then leads right on to it", async () => {
  await page.viewport(1000, 800);
  const MA3 = lesson("MA3");
  const origin = { kind: "catalog", path: "EI/BEI3.timetable" } as const;
  renderDialogs(
    profile("Plan A", [timetable("BEI3", [MA3], { origin })]),
    ({ open }) =>
      open.show({
        kind: "lesson",
        about: {
          profile: "Plan A",
          timetable: "BEI3",
          entry: { place: 0, lesson: MA3 },
          isChange: true,
        },
      }),
  );
  await page.getByRole("button", { name: "Öffnen" }).click();
  const question = page.getByRole("alertdialog");
  await new Promise((over) => setTimeout(over, 500));
  await expect.element(question).not.toBeInTheDocument();

  form.resolve();
  await expect.element(question).toBeVisible();
  const isShown = seenBy(() => document.querySelector("[data-popup]") !== null);
  await question.getByRole("button", { name: "Bearbeiten" }).click();
  await expect
    .element(page.getByRole("dialog", { name: "Termin bearbeiten" }))
    .toBeVisible();
  expect(isShown.stop()).toEqual([true]);
});
