import { flush } from "solid-js";
import { describe, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import { onWednesday } from "~/components/testing";
import { lesson } from "~/lib/model/testing";
import { DATES } from "~/lib/storage";
import { block, openWhole } from "./testing";

onWednesday();

const SIZES = [
  { width: 390, height: 844, is: { x: 0, width: 390 } },
  { width: 844, height: 390, is: { x: 464, width: 380 } },
  { width: 834, height: 1194, is: { width: 320 } },
  { width: 1440, height: 900, is: { width: 320 } },
];
const LONG = "Donaudampfschifffahrtselektrizitätenhauptbetriebswerk";
const EVENT = {
  title: { de: "Hochschultag", en: "University day" },
  startDate: "2026-10-21",
  noLectures: false,
};
/** So many at once that some share a block at every size */
const CROWD = ["EINS", "ZWEI", "DREI", "VIER", "FUENF", "SECHS", LONG].map(
  (name) => lesson(name, { column: "wednesday" }),
);

describe.each(SIZES)("at $width × $height", ({ is, ...size }) => {
  it("the all-day list has its days as its name and the place of the details", async () => {
    await openWhole([lesson("MA3")], { ...size, events: [EVENT] });
    document.querySelector<HTMLElement>("[data-chip]")!.click();
    const list = page.getByRole("dialog", {
      name: "Ganztägig: Mi",
      exact: true,
    });
    await expect
      .poll(() => list.element().getBoundingClientRect())
      .toMatchObject(is);
  });

  it("the list of a collected block has its name, and long ones wrap in it", async () => {
    await openWhole(CROWD, size);
    block(LONG).click();
    const list = page.getByRole("dialog", {
      name: "Termine zur selben Zeit",
      exact: true,
    });
    const long = list.getByRole("button", { name: new RegExp(LONG) });
    await expect.element(long).toBeVisible();
    expect(long.element().scrollWidth).toBe(long.element().clientWidth);
  });

  it("the details of a class are named so", async () => {
    await openWhole([lesson("PHY", { column: "wednesday" })], size);
    block("PHY").click();
    await expect
      .element(page.getByRole("dialog", { name: "Termin", exact: true }))
      .toBeVisible();
  });

  it.each(["details", "calendar"])(
    "nothing in the %s can be pressed while they move out",
    async (kind) => {
      const motion = document.createElement("style");
      motion.textContent =
        "[data-popup][data-ending-style] { transition: all 600s !important }";
      document.head.append(motion);
      onTestFinished(() => motion.remove());
      const { open, plan } = await openWhole(
        [lesson("PHY", { column: "wednesday" })],
        size,
      );
      if (kind === "details") block("PHY").click();
      else {
        plan.goTo({ week: "2026-10-26" });
        open.show({ kind: "calendar", anchor: document.body });
      }
      const button = page.getByRole("button", {
        name: kind === "details" ? "Termin ausschalten" : "Diese Woche",
        exact: true,
      });
      await expect.element(button).toBeVisible();
      const pressed = button.element();
      await button.click();
      expect(open.popup()).toBeUndefined();
      expect(pressed.isConnected).toBe(true);
      expect(pressed.closest("[inert]")).not.toBeNull();
    },
  );
});

it("the all-day list closes with its events, and stays closed when they come back", async () => {
  const app = await openWhole([lesson("MA3")], { events: [EVENT] });
  const semester = app.semester()!;
  document.querySelector<HTMLElement>("[data-chip]")!.click();
  const list = page.getByRole("dialog", { name: "Ganztägig: Mi" });
  await expect.element(list).toBeVisible();
  app.dates.change(() => ({ ...semester, events: [] }));
  flush();
  await expect.element(list).not.toBeInTheDocument();
  app.dates.change(() => semester);
  flush();
  expect(app.open.popup()).toBeUndefined();
  expect(localStorage.getItem(DATES.key)).toContain("Hochschultag");
});
