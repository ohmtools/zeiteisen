import { expect, test } from "./app";
import { profile, subject, timetable } from "./data";
import { FULL, linkTo, importDialog, openImport, popup } from "./data-tools";
import { openProfiles } from "./groups";

const LONG = "Ein-sehr-langer-Name-ohne-Leerzeichen-".repeat(3);
const SIZES = {
  "a small phone": { width: 360, height: 640 },
  "a phone on its side": { width: 844, height: 390 },
  "a tablet": { width: 834, height: 1194 },
};

for (const [name, viewport] of Object.entries(SIZES))
  test.describe(`on ${name}`, () => {
    test.use({ viewport });

    test("the list of what to delete can be read, and its buttons reached", async ({
      app,
      page,
    }) => {
      await app.open(FULL);
      await app.openSettings("Sicherung");
      await app.button("Daten löschen…").click();
      const dialog = popup(app, "Daten löschen");
      const list = dialog.getByRole("list");
      await expect
        .poll(async () => (await list.boundingBox())!.height)
        .toBeGreaterThan(80);
      const last = dialog.getByRole("checkbox").last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 1 });
      const confirm = app.button("Löschen", dialog);
      await confirm.scrollIntoViewIfNeeded();
      await expect(confirm).toBeInViewport({ ratio: 1 });
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(width).toBe(viewport.width);
    });

    test("the warning when sharing many timetables of one's own stays on the screen", async ({
      app,
    }) => {
      const many = Array.from({ length: 12 }, (_, i) =>
        timetable(`${LONG}${i}`, [subject(`F${i}`, {})]),
      );
      await app.open({ profiles: [profile("Plan A", many)] });
      await openProfiles(app, "Plan A");
      await app
        .button("Link", app.page.getByRole("group", { name: "Export" }))
        .click();
      const warning = popup(app, "Diese Stundenpläne mitschicken");
      for (const button of ["Abbrechen", "Link trotzdem kopieren"])
        await expect(app.button(button, warning)).toBeInViewport({ ratio: 1 });
      const last = warning.getByRole("listitem").last();
      await last.scrollIntoViewIfNeeded();
      await expect(app.button(".timetable", last)).toBeInViewport({
        ratio: 1,
      });
    });

    test("long names wrap in the import", async ({ app }) => {
      const mine = [subject("X", {})];
      await app.open({
        profiles: [profile("Plan A", [timetable(LONG, mine)])],
      });
      await openImport(app, "Plan A");
      await importDialog(app).getByLabel("Link").fill(linkTo(mine));
      await app.page.keyboard.press("Enter");
      const row = importDialog(app).getByRole("listitem");
      await expect(row).toBeVisible();
      const [box, outer] = await Promise.all([
        row.boundingBox(),
        importDialog(app).boundingBox(),
      ]);
      expect(box!.x + box!.width).toBeLessThanOrEqual(outer!.x + outer!.width);
      expect(
        await row.evaluate((one) => one.scrollWidth <= one.clientWidth),
      ).toBe(true);
    });
  });

test.describe("with large text on a small phone", () => {
  test.use({ viewport: SIZES["a small phone"] });

  test("the profile menu still names each profile", async ({ app, page }) => {
    await page.addInitScript(() =>
      addEventListener("DOMContentLoaded", () => {
        document.documentElement.style.fontSize = "32px";
      }),
    );
    await app.open({ profiles: [profile("BEI3"), profile("BEI5", [], true)] });
    await app.button("BEI3: Profil wechseln und exportieren").press("Enter");
    for (const name of ["BEI3", "BEI5"]) {
      const shown = app.dialog.getByText(name, { exact: true });
      await expect(shown).toBeVisible();
      const { needs, has } = await shown.evaluate((one) => ({
        needs: one.scrollWidth,
        has: one.clientWidth,
      }));
      expect(has, name).toBeGreaterThanOrEqual(needs);
    }
  });

  test("the profile menu and the import break their rows", async ({
    app,
    page,
  }) => {
    await page.addInitScript(() =>
      addEventListener("DOMContentLoaded", () => {
        document.documentElement.style.fontSize = "24px";
      }),
    );
    const [here, missing] = [[subject("X", {})], [subject("Y", {})]];
    await app.open({ profiles: [profile("Plan A", [timetable("X", here)])] });
    await openProfiles(app, "Plan A");
    const tooWide = () =>
      app.dialog
        .getByRole("button")
        .evaluateAll((all) =>
          all
            .filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth)
            .map(({ textContent }) => textContent),
        );
    expect(await tooWide()).toEqual([]);
    await app.button("Importieren…", app.dialog).click();
    const dialog = importDialog(app);
    await dialog.getByLabel("Link").fill(linkTo(here, missing));
    await page.keyboard.press("Enter");
    const upload = app.button("Dateien hochladen", dialog);
    await expect(upload).toHaveText("Dateien hochladen");
    await expect(upload).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole("textbox")).toBeInViewport({ ratio: 1 });
    expect(await tooWide()).toEqual([]);
  });
});

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the settings are 1000 × 720 px large", async ({ app }) => {
    await app.open(FULL);
    await app.openSettings("Allgemein");
    await expect
      .poll(() => popup(app, "Einstellungen").boundingBox())
      .toEqual({ x: 220, y: 90, width: 1000, height: 720 });
  });
});

test.describe("on a tablet that is turned", () => {
  test.use({ viewport: { width: 834, height: 1194 } });

  test("a dialog of the settings stays with what was typed", async ({
    app,
    page,
  }) => {
    await app.open(FULL);
    await app.openSettings("Katalog");
    await app.button("Katalog-URL…").click();
    const field = popup(app, "Katalog-URL").getByLabel("URL", { exact: true });
    await field.fill("https://catalog.example.org/");
    for (const [width, height] of [
      [1194, 834],
      [834, 1194],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(field).toBeVisible();
      await expect(field).toHaveValue("https://catalog.example.org/");
      await expect(field).toBeFocused();
    }
    await app.button("Abbrechen", popup(app, "Katalog-URL")).click();
    await expect(field).toHaveCount(0);
    await page.setViewportSize({ width: 1194, height: 834 });
    await expect(app.button("Katalog-URL…")).toBeVisible();
    await expect(field).toHaveCount(0);
  });
});

for (const [name, viewport] of [
  // All sizes there grow with the text: that is the same as a phone of 360 px that shrinks.
  ["with text of 200 % on a small phone", { width: 180, height: 370 }],
  ["in a window at 400 %", { width: 320, height: 256 }],
] as const)
  test.describe(name, () => {
    test.use({ viewport });

    test("nothing that scrolls in a popup shrinks to nothing", async ({
      app,
    }) => {
      const expectRoom = async (popup: string) => {
        await expect(app.dialog.last()).toBeVisible();
        await expect
          .poll(
            () =>
              app.dialog
                .last()
                .evaluate((dialog) =>
                  [...dialog.querySelectorAll("*")]
                    .filter(
                      (one) =>
                        ["auto", "scroll"].includes(
                          getComputedStyle(one).overflowY,
                        ) &&
                        one.scrollHeight > one.clientHeight + 1 &&
                        one.clientHeight < 36,
                    )
                    .map((one) => `${one.clientHeight} px: ${one.className}`),
                ),
            popup,
          )
          .toEqual([]);
      };
      const openAnew = () => app.open(FULL);
      await openAnew();
      await openProfiles(app, "Plan A");
      await expectRoom("the profiles");
      await app.button("Link", app.dialog).press("Enter");
      await expect(popup(app, "Diese Stundenpläne mitschicken")).toBeVisible();
      await expectRoom("the files to send");
      await openAnew();
      await openProfiles(app, "Plan A");
      await app.button("Neues Profil", app.dialog).press("Enter");
      await expect(app.dialog.getByLabel("Name")).toBeVisible();
      await expectRoom("the picker");
      await openAnew();
      await app.openPanel("Notizen");
      await app.button("Termin").press("Enter");
      await expect(app.dialog.getByLabel("Termin suchen")).toBeVisible();
      await expectRoom("the picker of a class");
      await app
        .button(/^Weitere Termine von/, app.dialog)
        .first()
        .press("Enter");
      await expectRoom("the dates of a class");
      await openAnew();
      await app.openSettings("Sicherung");
      await app.button("Daten löschen…").press("Enter");
      await expect(popup(app, "Daten löschen")).toBeVisible();
      await expectRoom("what to delete");
    });
  });
