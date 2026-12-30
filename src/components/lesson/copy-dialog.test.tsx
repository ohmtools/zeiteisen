import { expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import { lesson, profile, timetable } from "~/lib/model/testing";
import { closeTabs, refuse } from "~/state/catalog.testing";
import { renderDialogs } from "./testing";

it("a copy that the browser refuses to store is not told as done, but can be edited", async () => {
  await page.viewport(1000, 800);
  const MA3 = lesson("MA3");
  const app = renderDialogs(
    profile("Plan A", [timetable("Mine", [MA3]), timetable("Other", [])]),
    ({ open }) =>
      open.show({
        kind: "copy",
        about: {
          profile: "Plan A",
          timetable: "Mine",
          entry: { place: 0, lesson: MA3 },
          isChange: true,
        },
      }),
  );
  await page.getByRole("button", { name: "Öffnen" }).click();
  onTestFinished(closeTabs);
  refuse();
  await page.getByRole("button", { name: /^Other/ }).click();
  await expect
    .element(page.getByText("Nur in diesem Tab geändert, nicht gespeichert."))
    .toBeVisible();
  await expect
    .element(page.getByText("Termin in „Other“ kopiert."))
    .not.toBeInTheDocument();
  expect(app.profiles.open().timetables[1].entries).toHaveLength(1);
  await page.getByRole("button", { name: "Bearbeiten" }).click();
  await expect
    .element(page.getByRole("dialog", { name: "Termin bearbeiten" }))
    .toBeVisible();
});
