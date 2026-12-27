import type { Locator } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, profile } from "./data";
import { bme1, openCategory, openProfiles, panel } from "./groups";

test.use(WITHOUT_MOTION);

const opacity = (block: Locator, value: string) =>
  expect(block).toHaveCSS("opacity", value);

/** Only the blocks of 2.1 stand out */
const only21 = async (app: App, dimmed: boolean) => {
  await opacity(app.block("TM Ue · 2.1 KA.2"), "1");
  await opacity(app.block("CAD Pr · 2.1"), "1");
  await opacity(app.block("TM SU"), dimmed ? "0.3" : "1");
  await opacity(app.block("WT Pr · 3.1"), dimmed ? "0.3" : "1");
};

test.describe("the classes of a group stand out in the grid", () => {
  test("under the pointer, also in a locked profile", async ({ app, page }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()], true)] });
    await app.openPanel("Gruppen");
    const { x, y, width, height } = (await app.button("2.1").boundingBox())!;
    await page.mouse.move(x + width / 2, y + height / 2);
    await only21(app, true);
    await page.mouse.move(x + width / 2, y + 200);
    await page.mouse.move(5, 5);
    await only21(app, false);
  });

  test("a group without classes on dims everything, one without classes nothing", async ({
    app,
  }) => {
    await app.open({ profiles: [profile("Plan A", [BEI3, bme1()])] });
    await app.openPanel("Gruppen");
    await app.button("2.2").last().hover();
    await opacity(app.block("TM SU"), "0.3");
    await opacity(app.block("PHY SU"), "0.3");
  });

  test("with the keyboard's focus, not after a press", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()])] });
    await app.openPanel("Gruppen");
    await app.button("Kategorie 2 öffnen").focus();
    await page.keyboard.press("Tab");
    await expect(app.button("2.1")).toBeFocused();
    await only21(app, true);
    await page.keyboard.press("Shift+Tab");
    await only21(app, false);

    await app.button("2.1").click();
    await app.button("2.1").click();
    await page.mouse.move(5, 5);
    await only21(app, false);
  });

  test("no longer once its cell is gone from under the pointer", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()])] });
    await app.openPanel("Gruppen");
    await openCategory(app, 2);
    await app.button("2.1").hover();
    await only21(app, true);
    await app.button("Zurück").press("Enter");
    await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
    await page.mouse.move(5, 5);
    await only21(app, false);
  });

  test("while its category is open, and no longer once the panel is closed", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()])] });
    await app.openPanel("Gruppen");
    await openCategory(app, 2);
    await page.mouse.move(5, 5);
    await only21(app, true);
    await app.button("Schließen", panel(app)).click();
    await expect(panel(app)).toHaveCount(0);
    await only21(app, false);
    await app.openPanel("Gruppen");
    await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
    await only21(app, false);
  });
});

test("choosing another profile with its category open leaves the focus at the profiles' button", async ({
  app,
}) => {
  await app.open({
    profiles: [profile("Plan A", [bme1()]), profile("Plan B", [BEI3])],
  });
  await app.openPanel("Gruppen");
  await openCategory(app, 3);
  await openProfiles(app, "Plan A");
  await app.button("Plan B", app.dialog).press("Enter");
  await expect(app.dialog).toHaveCount(0);
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(app.button("Kategorie 3 öffnen")).toHaveCount(0);
  await expect(
    app.button("Plan B: Profil wechseln und exportieren"),
  ).toBeFocused();
});

test("the panel stands beside the grid, its header has “Schließen” but no lock", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await app.openPanel("Gruppen");
  const side = (await panel(app).boundingBox())!;
  const grid = (await app.grid.boundingBox())!;
  expect(side.x).toBeGreaterThanOrEqual(grid.x + grid.width - 1);
  expect(side.width).toBeCloseTo(340, -1);
  await expect(app.button("Schließen", panel(app))).toBeVisible();
  await expect(
    app.button("Profil gegen Änderungen sperren", panel(app)),
  ).toHaveCount(0);
  await expect(app.button("Profil gegen Änderungen sperren")).toHaveCount(1);
});

test("names of buttons without a text show as a tooltip", async ({ app }) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await app.openPanel("Gruppen");
  for (const name of [
    "BME1 umbenennen oder entfernen",
    "BME1 herunterladen",
    "Kategorie 2 öffnen",
    "Alle Gruppen in Kategorie 2 wählen",
    "2.1",
  ])
    await expect(app.button(name)).toHaveAttribute("title", name);
});

test("a panel open since the start gives the focus to its button, too, once it is closed with the keyboard", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  const notes = app.page.getByRole("region", { name: "Notizen" });
  await app.button("Schließen", notes).press("Enter");
  await expect(notes).toHaveCount(0);
  await expect(app.button("Notizen")).toBeFocused();
});

test("the three ways to export a profile each have their name in one line", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await openProfiles(app, "Plan A");
  const ways = app.dialog.getByRole("group", { name: "Export" });
  await expect(ways.getByRole("button")).toHaveCount(3);
  const lines = await ways.getByRole("button").evaluateAll((buttons) =>
    buttons.map((button) => {
      const name = document.createRange();
      name.selectNodeContents(button.lastChild!);
      const rows = [...name.getClientRects()].map(({ top }) => top);
      return `${button.textContent.trim()}: ${new Set(rows).size}`;
    }),
  );
  expect(lines).toEqual([".ics: 1", "Link: 1", ".profile: 1"]);
});
