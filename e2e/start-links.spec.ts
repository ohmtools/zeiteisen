import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, profile, SUBJECTS, timetable } from "./data";
import { linkTo, popup } from "./data-tools";

// What a link may hold and how it is read stands in the reference values, the dialog in `data-import`.

test.use(WITHOUT_MOTION);

const KNOWN = (name: string) =>
  `Was der Link enthält, hast du schon: zum Profil „${name}“ gewechselt.`;
const PLAN_A = profile("Plan A", [BEI3]);
const PLAN_B = profile("Plan B", [
  timetable("Wahlfach", [{ ...SUBJECTS[3], name: "WAHL" }]),
]);
const BOTH = { profiles: [PLAN_A, PLAN_B], active: "Plan A" };

const hash = (...timetables: Parameters<typeof linkTo>) =>
  new URL(linkTo(...timetables)).hash;
const TO_B = hash(PLAN_B.timetables[0].subjects.subjects);

const showsProfile = (app: App, name: string) =>
  expect(
    app.page.getByRole("button", {
      name: `${name}: Profil wechseln und exportieren`,
      includeHidden: true,
    }),
  ).toBeAttached();

for (const address of ["/", "/s/"])
  test(`a link to ${address} with what a profile holds already opens that profile, and says so`, async ({
    app,
    page,
  }) => {
    await app.open(BOTH, `${address}${TO_B}`);
    await showsProfile(app, "Plan B");
    await expect(app.toasts.getByText(KNOWN("Plan B"))).toBeVisible();
    await expect(app.dialog).toHaveCount(0);
    await expect(page).toHaveURL("/");
    expect(await app.stored("tt.active.v1")).toBe('"Plan B"');
  });

test("the open profile is not left for another with the same content, and nothing is said", async ({
  app,
  page,
}) => {
  await app.open(
    { profiles: [PLAN_A, profile("Plan C", [BEI3])], active: "Plan C" },
    `/s/${hash(SUBJECTS)}`,
  );
  await showsProfile(app, "Plan C");
  await expect(page).toHaveURL("/");
  await expect(
    app.block("MA3 SU").or(app.block("PHY SU")).first(),
  ).toBeVisible();
  await expect(app.toasts.getByRole("listitem")).toHaveCount(0);
});

test.describe("a link with something new", () => {
  const NEW = [{ ...SUBJECTS[0], name: "NEU" }];
  test.use({ catalog: { "timetables/EI/Neu.timetable": NEW } });

  test("asks first and stays in the address until it is answered", async ({
    app,
    page,
  }) => {
    const link = `/s/${hash(NEW)}`;
    await app.open(BOTH, link);
    const dialog = popup(app, "Profil importieren");
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(link);
    await page.reload();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL("/");
    await showsProfile(app, "Plan A");
    await page.reload();
    await expect(app.button("Einstellungen")).toBeEnabled();
    await expect(dialog).toHaveCount(0);
  });

  test("is asked about on the very first visit, too", async ({ app, page }) => {
    await app.open({}, `/s/${hash(NEW)}`);
    const dialog = popup(app, "Profil importieren");
    await expect(dialog).toBeVisible();
    await app.press(app.button("Importieren", dialog));
    await app.showDay("Mo");
    await expect(app.block("NEU SU")).toBeVisible();
    await expect(page).toHaveURL("/");
  });

  test("opened in a tab that has the app already is asked about there", async ({
    app,
    page,
  }) => {
    await app.open(BOTH);
    await expect(app.button("Einstellungen")).toBeEnabled();
    await page.evaluate((hash) => void (location.hash = hash), hash(NEW));
    await expect(popup(app, "Profil importieren")).toBeVisible();
  });

  test("gives way to the next link, also to one that only opens a profile", async ({
    app,
    page,
  }) => {
    await app.open(BOTH, `/s/${hash(NEW)}`);
    const dialog = popup(app, "Profil importieren");
    await expect(dialog).toBeVisible();
    await page.evaluate((hash) => void (location.hash = hash), TO_B);
    await expect(app.toasts.getByText(KNOWN("Plan B"))).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });

  test("stays open over a broken one that comes after it, and in the address", async ({
    app,
    page,
  }) => {
    const link = `/s/${hash(NEW)}`;
    await app.open(BOTH, link);
    const dialog = popup(app, "Profil importieren");
    await expect(dialog).toBeVisible();
    await page.evaluate(() => void (location.hash = "#v=9&t=nonsense"));
    await expect(
      app.toasts.getByText("Kein gültiger Link und keine gültige Profildatei."),
    ).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(link);
  });
});

for (const [what, link] of [
  ["a broken one", "/s/#v=9&t=nonsense"],
  ["one without anything", "/s/#v=1"],
  ["one whose end a program cut off", "/s/#t=3GeMotOw.2"],
])
  test(`a link that is none is named as such and leaves all as it is: ${what}`, async ({
    app,
    page,
  }) => {
    await app.open(BOTH, link);
    await expect(
      app.toasts.getByText("Kein gültiger Link und keine gültige Profildatei."),
    ).toBeVisible();
    await showsProfile(app, "Plan A");
    await expect(app.dialog).toHaveCount(0);
    await expect(page).toHaveURL("/");
  });

test("an address without a link shows the app and gives way to its own", async ({
  app,
  page,
}) => {
  await app.open(BOTH, "/s/");
  await showsProfile(app, "Plan A");
  await expect(page).toHaveURL("/");
  await expect(app.toasts.getByRole("listitem")).toHaveCount(0);
});

test("the way back out of the app is one step, not one more for the link", async ({
  app,
  page,
}) => {
  await page.goto("about:blank");
  await app.open(BOTH, `/s/${TO_B}`);
  await showsProfile(app, "Plan B");
  await expect(page).toHaveURL("/");
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

test("a link made to do harm, that names thousands of timetables, does not stop the app", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await expect(app.button(/^Plan A/)).toBeVisible();
  await page.evaluate(() => {
    const names = Array.from({ length: 3000 }, (_, i) => `t=none${i}`);
    location.hash = `v=1&${names.join("&")}`;
  });
  // Whether it asks or refuses: it answers.
  await expect(app.dialog.or(app.toasts.getByRole("listitem"))).toBeVisible();
});
