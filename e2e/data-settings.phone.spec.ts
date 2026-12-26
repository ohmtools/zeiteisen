import { expect, test } from "./app";
import { CATALOG } from "./data";
import { FULL, popup } from "./data-tools";

test.use({ catalog: CATALOG });

test("on the phone the list of sections says what is set, and “Zurück” leads to it", async ({
  app,
  page,
}) => {
  await app.open(FULL);
  await app.button("Einstellungen").tap();
  const list = page.getByRole("navigation", { name: "Einstellungen" });
  await expect(list.getByRole("button")).toHaveText([
    /^Allgemein\s*Deutsch$/,
    /^Eigene Dateien\s*3 eigene$/,
    /^Katalog\s*Einfrieren$/,
    /^Sicherung$/,
    /^Über\s*v\d+\.\d+\.\d+/,
  ]);
  await list.getByRole("button", { name: /^Katalog/ }).tap();
  await app.tab("Auto-Update").tap();
  await app.button("Zurück").tap();
  await expect(list.getByRole("button", { name: /^Katalog/ })).toHaveText(
    /Auto-Update$/,
  );
});

test("a dialog of the settings opens over them and gives the focus back", async ({
  app,
  page,
}) => {
  await app.open(FULL);
  await app.openSettings("Sicherung");
  await app.button("Daten löschen…").tap();
  const dialog = popup(app, "Daten löschen");
  await expect(app.button("Löschen", dialog)).toBeInViewport({ ratio: 1 });
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(app.button("Daten löschen…")).toBeInViewport({ ratio: 1 });
  await expect(app.button("Daten löschen…")).toBeFocused();
});
