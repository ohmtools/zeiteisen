import type { Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, profile, SUBJECTS, type Stored } from "./data";
import { refuse } from "./data-tools";

// Several tabs of the app at once. Profiles, notes, catalog and deleted data in two tabs stand in
// `groups-profiles`, `notes`, `data-catalog`, `data-delete`.

test.use(WITHOUT_MOTION);

const PLAN: Stored = {
  profiles: [profile("Plan A", [BEI3]), profile("Plan B")],
  active: "Plan A",
};

async function twoTabs(app: App, page: Page, stored = PLAN) {
  await app.open(stored);
  await expect(app.block("PHY SU")).toBeVisible();
  const other = app.inTab(await page.context().newPage());
  await other.page.goto("/");
  await expect(other.block("PHY SU")).toBeVisible();
  return other;
}

const speaks = (page: Page, language: string) =>
  expect(page.locator("html")).toHaveAttribute("lang", language);

const speakEnglish = async (app: App) => {
  await app.openSettings("Allgemein");
  await app.tab("English").click();
  await speaks(app.page, "en");
  // Where a new language starts the app anew, the start has to be over.
  await expect(app.block("PHY SU")).toBeAttached();
  await expect(
    app.page.getByRole("button", { name: "Groups", includeHidden: true }),
  ).toBeEnabled();
  await app.page.waitForLoadState("networkidle");
};

test("a language chosen in one tab is spoken in the others", async ({
  app,
  page,
}) => {
  const other = await twoTabs(app, page);
  await speakEnglish(other);
  await speaks(page, "en");
  await expect(app.button("Settings")).toBeVisible();
  await expect(app.block("PHY SU")).toBeVisible();
});

test("what is being typed in the other tab outlives a new language", async ({
  app,
  page,
}) => {
  const other = await twoTabs(app, page);
  await app.button("Plan A: Profil wechseln und exportieren").click();
  await app.button("„Plan A“ umbenennen", app.dialog).click();
  const name = app.dialog.getByRole("textbox");
  await name.fill("Drittes Semester");
  await speakEnglish(other);
  await page.bringToFront();
  await expect(name).toHaveValue("Drittes Semester");
  await expect(name).toBeFocused();
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => JSON.parse((await app.stored("tt.profiles.v1"))!)[0].name)
    .toBe("Drittes Semester");
  await speaks(page, "en");
});

test("a change that exists in one tab only outlives a new language, too", async ({
  app,
  page,
}) => {
  const other = await twoTabs(app, page);
  await refuse(page, { write: ["tt.profiles.v1"] });
  await app.button("Profil gegen Änderungen sperren").click();
  await speakEnglish(other);
  await expect(
    app.button(
      /^(Profil für Änderungen entsperren|Unlock the profile for changes)$/,
    ),
  ).toBeVisible();
});

test("a tab takes over what another one stores, and writes nothing itself", async ({
  app,
  page,
}) => {
  const other = await twoTabs(app, page);
  await page.evaluate(() => {
    const written: string[] = ((window as { written?: string[] }).written = []);
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      written.push(key);
      setItem.call(this, key, value);
    };
  });
  await other.button("Profil gegen Änderungen sperren").click();
  await expect(app.button("Profil für Änderungen entsperren")).toBeVisible();
  await other.page.keyboard.press("n");
  await other.notes.fill("Blatt 3");
  await expect(app.page.getByText("Blatt 3")).toBeVisible();
  expect(
    await page.evaluate(() => (window as { written?: string[] }).written),
  ).toEqual([]);
});

test("a storage emptied elsewhere leaves the tab as on a first visit", async ({
  app,
  page,
}) => {
  const other = await twoTabs(app, page);
  await other.page.evaluate(() => localStorage.clear());
  await expect(
    page.getByRole("heading", { name: "Willkommen bei Zeiteisen" }),
  ).toBeVisible();
  await expect(app.block("PHY SU")).toHaveCount(0);
});

test("each tab keeps its week, view and panel", async ({ app, page }) => {
  const other = await twoTabs(app, page, {
    profiles: [profile("Plan A", [BEI3])],
  });
  await app.button("Nächste Woche").click();
  await app.button("Gruppen").click();
  await expect(app.block("MA3 SU")).toBeVisible();
  await other.button("Profil gegen Änderungen sperren").click();
  await expect(app.button("Profil für Änderungen entsperren")).toBeVisible();
  await expect(app.button(/KW 44/)).toBeVisible();
  await expect(app.button("Gruppen")).toHaveAttribute("aria-pressed", "true");
  await expect(other.button(/KW 43/)).toBeVisible();
  await expect(other.button("Gruppen")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("the width of a panel is the device's: kept, one for each, not beyond what fits", async ({
  app,
  page,
}) => {
  await app.open({
    ...PLAN,
    notes: "Blatt 3",
    raw: { "tt.width.groups.v1": "500", "tt.width.notes.v1": "9999" },
  });
  const edge = page.getByRole("separator", { name: "Breite der Seitenleiste" });
  const width = async () => Number(await edge.getAttribute("aria-valuenow"));
  await expect(page.getByText("Blatt 3")).toBeVisible();
  await expect.poll(width).toBe(640);
  await app.button("Gruppen").click();
  await expect.poll(width).toBe(500);
  await edge.press("ArrowLeft");
  await expect.poll(width).toBeGreaterThan(500);
  const wider = await width();
  await expect.poll(() => app.stored("tt.width.groups.v1")).toBe(String(wider));
  await page.reload();
  await app.button("Gruppen").click();
  await expect.poll(width).toBe(wider);
});

test("a class with a changed group is stored in the form that all versions read", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.button("Gruppen").click();
  await app.button("2.1").first().click();
  await expect
    .poll(async () => JSON.parse((await app.stored("tt.profiles.v1"))!))
    .toEqual([
      profile("Plan A", [
        {
          ...BEI3,
          subjects: {
            subjects: SUBJECTS,
            extra: SUBJECTS.map(({ group }) => ({
              enabled: !(group?.category === 2 && group.index === 1),
            })),
          },
        },
      ]),
    ]);
});
