import { expect, test } from "./app";
import { BEI3, profile } from "./data";

for (const [name, first] of [
  ["Plan A: Profil wechseln und exportieren", "Plan A"],
  [/^Diese Woche/, "Vorheriger Monat"],
] as const)
  test(`the first key of all opens ${name} with the focus in it`, async ({
    app,
    page,
  }) => {
    await app.open({ profiles: [profile("Plan A", [BEI3])] });
    await page.getByRole("button", { name }).focus();
    await page.keyboard.press("Enter");
    await expect(app.button(first, app.dialog)).toBeFocused();
  });
