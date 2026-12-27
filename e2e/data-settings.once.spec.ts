import AxeBuilder from "@axe-core/playwright";

import { expect, test } from "./app";
import { CATALOG } from "./data";
import { FULL, PLAN_A, popup, refuse, section } from "./data-tools";
import { storage } from "./start";

test.use({ catalog: CATALOG });

const SECTIONS = [
  "Allgemein",
  "Eigene Dateien",
  "Katalog",
  "Sicherung",
  "Über",
];

test("the settings have five sections, the first one open", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [PLAN_A] });
  await app.button("Einstellungen").click();
  const settings = popup(app, "Einstellungen");
  await expect(settings.getByRole("navigation").getByRole("button")).toHaveText(
    SECTIONS,
  );
  await expect(
    settings.getByRole("heading", { name: "Allgemein" }),
  ).toBeVisible();
  await expect(
    page.getByText("Hell und dunkel folgen dem Browser."),
  ).toBeVisible();
  await section(app, "Über");
  await expect(settings.getByText(/^v\d+\.\d+\.\d+/)).toBeVisible();
  await expect(
    settings.getByText("Deine Daten bleiben in diesem Browser."),
  ).toBeVisible();
  await expect(
    settings.getByRole("link", { name: "Quellcode auf GitHub" }),
  ).toHaveAttribute("href", "https://github.com/ohmtools/zeiteisen");
});

test.describe("in English", () => {
  test.use({ locale: "en-GB" });

  test("the settings speak it, too", async ({ app, page }) => {
    await app.open(FULL);
    await app.button("Settings").click();
    await expect(page.getByRole("navigation").getByRole("button")).toHaveText([
      "General",
      "Own files",
      "Catalog",
      "Backup",
      "About",
    ]);
    await section(app, "Own files");
    await expect(app.button("Use catalog dates own file")).toBeVisible();
    await section(app, "Backup");
    await app.button("Delete data…").click();
    await expect(popup(app, "Delete data").getByRole("checkbox")).toHaveCount(
      6,
    );
  });
});

test("a language the browser refuses to store holds in this tab, which says so", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [PLAN_A] });
  // Else what the catalog answers is refused first, and said in German.
  await expect.poll(() => app.stored("tt.sources.v1")).not.toBeNull();
  await app.button("Einstellungen").click();
  await refuse(page, { write: ["*"] });
  await app.tab("English").click();
  await expect(
    page.getByText(
      "Your browser refused to save the change; it will be gone after a reload.",
    ),
  ).toBeVisible();
  await expect(app.tab("English")).toHaveAttribute("aria-selected", "true");
  await expect(popup(app, "Settings")).toBeVisible();
  expect(await app.stored("PARAGLIDE_LOCALE")).toBeNull();
});

test("the skill is a ZIP that comes with the app", async ({ app, page }) => {
  await app.open({ profiles: [PLAN_A] });
  await app.openSettings("Eigene Dateien");
  await app.button("Mit KI erstellen…").click();
  const dialog = popup(app, "Eigene Dateien mit KI erstellen");
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  await expect(dialog.getByText(/^KI kann Fehler machen/)).toBeVisible();
  const skill = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByText("Skill herunterladen").click(),
  ]).then(([download]) => download);
  expect(skill.suggestedFilename()).toBe("zeiteisen-generator.zip");
  expect(await skill.failure()).toBeNull();
});

test("the debug info counts, but names nothing of the user's", async ({
  app,
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await app.open(FULL);
  await app.openSettings("Über");
  await app.button("Debug-Infos").click();
  const field = page.getByRole("textbox", { name: "Debug-Infos" });
  await expect(field).toHaveValue(/^Zeiteisen debug info\n/);
  const report = await field.inputValue();
  for (const line of [
    /^## App\n {2}version: \d+\.\d+\.\d+/m,
    /^## Device$/m,
    /^## This page load/m,
    /^## Errors\n {2}none since the page started$/m,
    /^## Service worker$/m,
    /^## Storage$/m,
    /^ {2}tt\.profiles\.v1: [\d.]+ KB$/m,
    /^ {2}profiles: 2$/m,
    /^ {2}active profile: 1 timetables, 7 classes, 7 enabled$/m,
    /^ {2}catalog: freeze, built-in URL$/m,
  ])
    expect(report).toMatch(line);
  for (const mine of ["Plan A", "BEI3", "MA3", "Gauß", "Übungsblatt"])
    expect(report).not.toContain(mine);
  await app.button("Kopieren").click();
  await expect(app.toasts.getByText("Debug-Infos kopiert.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    report,
  );
});

test.describe("after a mistake", () => {
  test.use({ expectedErrors: /broken/ });

  test("the debug info names it, and when the app came back, also where it cannot be copied", async ({
    app,
    page,
  }) => {
    await app.open(FULL);
    await page.evaluate(() => {
      queueMicrotask(() => {
        throw new Error("broken");
      });
      const show = (state: string) => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: state,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      };
      show("hidden");
      show("visible");
      navigator.clipboard.writeText = () => Promise.reject(new Error("no"));
    });
    await app.openSettings("Über");
    await app.button("Debug-Infos").click();
    const field = page.getByRole("textbox", { name: "Debug-Infos" });
    await expect(field).toHaveValue(/Z: Uncaught Error: broken$/m);
    await expect(field).toHaveValue(/Z: hidden for 0s, next frame after /);
    await app.button("Kopieren").click();
    await expect(
      app.toasts.getByText(
        "Kopieren fehlgeschlagen. Text markieren und von Hand kopieren.",
      ),
    ).toBeVisible();
  });
});

test("opening every section and dialog changes nothing stored, and axe finds nothing", async ({
  app,
  page,
}) => {
  await app.open(FULL);
  await expect.poll(() => app.stored("tt.catalog.v1")).toContain("BEI5");
  const before = await storage(page);
  // Until it stands: a popup that is still fading in has too little contrast.
  const check = (where: string) =>
    expect(async () => {
      const { violations } = await new AxeBuilder({ page })
        .include("[role=dialog]")
        .analyze();
      expect(
        violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`),
        where,
      ).toEqual([]);
    }).toPass();
  await app.button("Einstellungen").click();
  for (const name of SECTIONS) {
    await section(app, name);
    await check(name);
  }
  for (const [where, row, leave] of [
    ["Eigene Dateien", "Eigene Studiengänge entfernen…", "Schließen"],
    ["Eigene Dateien", "Mit KI erstellen…", "Schließen"],
    ["Katalog", "Katalog-URL…", "Abbrechen"],
    ["Sicherung", "Daten löschen…", "Abbrechen"],
    ["Über", "Debug-Infos", "Schließen"],
  ] as const) {
    await section(app, where);
    await app.button(row).click();
    await expect(app.dialog.last()).toBeVisible();
    await check(row);
    await app.button(leave, app.dialog.last()).first().click();
    await expect(app.dialog).toHaveCount(1);
  }
  expect(await storage(page)).toEqual(before);
});
