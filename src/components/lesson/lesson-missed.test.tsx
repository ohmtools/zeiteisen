import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { missPart } from "~/components/testing";
import { lesson, profile, timetable } from "~/lib/model/testing";
import type { App } from "~/state/app";
import { renderDialogs } from "./testing";

const held = vi.hoisted(() => ({
  calendar: Promise.withResolvers<void>(),
  question: Promise.withResolvers<void>(),
}));
vi.mock(import("~/components/ui/calendar"), async (original) => {
  await held.calendar.promise;
  return original();
});
vi.mock(
  import("~/components/ohmtools/popup-question-parts"),
  async (original) => {
    await held.question.promise;
    return original();
  },
);

// A screen reader is told it in a place of its own.
const said = page.getByText(/^Ein Teil der App konnte/).first();
const pause = () => new Promise((over) => setTimeout(over, 500));

const MA3 = lesson("MA3", { days: ["2026-10-07"] });
const ofCatalog = { kind: "catalog", path: "EI/BEI3.timetable" } as const;
const PROFILE = profile("Plan A", [
  timetable("BEI3", [MA3], { origin: ofCatalog }),
  timetable("Mine", [MA3]),
]);
const edit =
  (name: string) =>
  ({ open }: App) =>
    open.show({
      kind: "lesson",
      about: {
        profile: "Plan A",
        timetable: name,
        entry: { place: 0, lesson: MA3 },
        isChange: true,
      },
    });

it("where the question does not come, it is said, and nothing opens long after the press", async () => {
  await page.viewport(1000, 800);
  const { open } = renderDialogs(PROFILE, edit("BEI3"));
  await page.getByRole("button", { name: "Öffnen" }).click();
  await pause();
  missPart();
  await expect.element(said).toBeVisible();
  expect(open.popup()).toBeUndefined();
  held.question.resolve();
  await pause();
  await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Öffnen" }).click();
  await expect.element(page.getByRole("alertdialog")).toBeVisible();
});

it("where the calendar does not come, its place folds up again, and the next press unfolds it", async () => {
  await page.viewport(1000, 800);
  renderDialogs(PROFILE, edit("Mine"));
  await page.getByRole("button", { name: "Öffnen" }).click();
  const button = page.getByRole("button", { name: "Im Kalender wählen" });
  await button.click();
  await expect.element(button).toHaveAttribute("aria-expanded", "true");
  await pause();
  missPart();
  await expect.element(said).toBeVisible();
  await expect.element(button).toHaveAttribute("aria-expanded", "false");

  held.calendar.resolve();
  await button.click();
  await expect.element(page.getByRole("grid")).toBeVisible();
});
