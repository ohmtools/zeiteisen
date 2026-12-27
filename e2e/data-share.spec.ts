import { expect, test, type App } from "./app";
import {
  CATALOG,
  profile,
  shortHash,
  SUBJECTS,
  timetable,
  type Profile,
} from "./data";
import { importDialog, openImport, popup } from "./data-tools";
import { openProfiles } from "./groups";

const origin = { kind: "catalog", path: "EI/BEI3.timetable" } as const;
const SHARED = profile("Plan A", [
  timetable("BEI3", SUBJECTS, { origin, off: [2] }),
]);

test.use({ catalog: CATALOG });

/** Every class with whether it is on; a link brings them in an order of its own. */
const choice = ({ timetables }: Profile) =>
  timetables.map(({ name, origin, subjects }) => ({
    name,
    origin,
    classes: subjects.subjects
      .map((one, i) => shortHash([one, subjects.extra[i].enabled]))
      .sort(),
  }));

// The others need none after a press.
test.beforeEach(async ({ context, browserName }) => {
  if (browserName === "chromium")
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
});

const exports = (app: App) => app.page.getByRole("group", { name: "Export" });

test("a copied link, pasted, brings the timetables with the same classes chosen", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [SHARED] });
  await openProfiles(app, "Plan A");
  await app.press(app.button("Link", exports(app)));
  await expect(app.toasts.getByText("Link kopiert.")).toBeVisible();
  await expect(app.button("Kopiert")).toBeVisible();

  await page.keyboard.press("Escape");
  await openImport(app, "Plan A");
  const field = importDialog(app).getByLabel("Link", { exact: true });
  await field.focus();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(field).toHaveValue(/\/s\/#t=.+&v=1$/);
  await expect(
    importDialog(app).getByText("Link mit 1 Stundenplan erkannt"),
  ).toBeVisible();
  await app.press(app.button("Weiter", importDialog(app)));
  const name = importDialog(app).getByLabel("Name", { exact: true });
  await expect(name).toBeFocused();
  await name.fill("Von Mia");
  await app.press(app.button("Importieren", importDialog(app)));
  await expect(
    app.toasts.getByText("Profil „Von Mia“ importiert."),
  ).toBeVisible();
  await expect(importDialog(app)).toHaveCount(0);
  await expect.poll(() => app.stored("tt.active.v1")).toBe('"Von Mia"');
  const [, added] = JSON.parse((await app.stored("tt.profiles.v1"))!);
  expect(choice(added)).toEqual(choice(SHARED));
});

test("a profile goes out as a file and comes back beside the first", async ({
  app,
}) => {
  await app.open({ profiles: [SHARED] });
  await openProfiles(app, "Plan A");
  const file = await app.download(app.button(".profile"));
  expect(file.name).toBe("Plan A.profile");
  await app.page.keyboard.press("Escape");
  await openImport(app, "Plan A");
  await app.upload(app.button("Profildatei wählen…"), file);
  await expect(
    app.toasts.getByText("Profil „Plan A 2“ importiert."),
  ).toBeVisible();
  await expect(importDialog(app)).toHaveCount(0);
});

test("a timetable that a link cannot bring is offered as a file, and the link copied all the same", async ({
  app,
}) => {
  await app.open({
    profiles: [profile("Plan A", [timetable("Eigener", SUBJECTS.slice(2))])],
  });
  await openProfiles(app, "Plan A");
  await app.press(app.button("Link", exports(app)));
  const warning = popup(app, "Diese Stundenpläne mitschicken");
  const file = await app.download(app.button(".timetable", warning));
  expect(file.name).toBe("Eigener.timetable");
  expect(JSON.parse(file.text)).toEqual(SUBJECTS.slice(2));
  await expect(
    app.toasts.getByText("Stundenplandatei gespeichert."),
  ).toBeVisible();
  await app.press(app.button("Link trotzdem kopieren", warning));
  await expect(app.toasts.getByText("Link kopiert.")).toBeVisible();
  await expect(warning).toHaveCount(0);
});
