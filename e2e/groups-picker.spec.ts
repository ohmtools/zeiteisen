import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { CATALOG, profile, subject, timetable } from "./data";
import { bme1, nameField, openProfiles, storedProfiles } from "./groups";

test.use(WITHOUT_MOTION);

const EMPTY = [profile("Plan A"), profile("Plan B")];
const OTHER = [subject("TI", {})];

const openAdd = async (app: App) => {
  await app.openPanel("Gruppen");
  await app.press(app.button("Stundenpläne hinzufügen").first());
  await expect(app.button("Hinzufügen", app.dialog)).toBeVisible();
};

test.describe("with a catalog", () => {
  test.use({ catalog: CATALOG });

  test("a timetable of the catalog is added and shows in the grid", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: EMPTY });
    await openAdd(app);
    // The name is its label
    await app.press(app.dialog.getByText("BEI3", { exact: true }));
    await expect(
      app.dialog.getByRole("checkbox", { name: "BEI3" }),
    ).toBeChecked();
    await app.press(app.button("Hinzufügen", app.dialog));
    await expect(app.dialog).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "BEI3" })).toBeVisible();
    await app.backToGrid();
    await app.showDay("Mi");
    await expect(app.block("PHY SU")).toBeVisible();
  });

  test("a file is uploaded and picked, a second one, too", async ({ app }) => {
    await app.open({ profiles: EMPTY });
    await openAdd(app);
    const upload = app.button("Datei hochladen…", app.dialog);
    for (const name of ["Eins", "Zwei"])
      await app.upload(upload, {
        name: `${name}.timetable`,
        text: JSON.stringify([subject(name, {})]),
      });
    await app.press(app.button("Hinzufügen", app.dialog));
    await expect(app.dialog).toHaveCount(0);
    const [{ timetables }] = await storedProfiles(app);
    expect(timetables).toEqual(
      ["Eins", "Zwei"].map((name) => timetable(name, [subject(name, {})])),
    );
  });

  test("the reason for a refused file comes into sight, it stands below everything", async ({
    app,
  }) => {
    await app.open({
      profiles: [
        profile("Plan A"),
        profile(
          "Plan B",
          Array.from({ length: 20 }, (_, i) =>
            timetable(`T${i}`, [subject(`F${i}`, {})]),
          ),
        ),
      ],
    });
    await openAdd(app);
    await app.upload(app.button("Datei hochladen…", app.dialog), {
      name: "Kaputt.timetable",
      text: "{",
    });
    await expect(app.dialog.getByText(/^Kaputt\.timetable: /)).toBeInViewport({
      ratio: 1,
    });
  });
});

test("the list of timetables scrolls, the buttons stay in sight", async ({
  app,
}) => {
  await app.open({
    profiles: [
      profile("Plan A"),
      profile(
        "Plan B",
        Array.from({ length: 40 }, (_, i) =>
          timetable(`T${i}`, [subject(`F${i}`, {})]),
        ),
      ),
    ],
  });
  await openAdd(app);
  const last = app.dialog.getByRole("checkbox", { name: "T39" });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(app.button("Hinzufügen", app.dialog)).toBeInViewport({
    ratio: 1,
  });
});

test("long names wrap, nothing sticks out at the side", async ({ app }) => {
  await app.open({
    profiles: [
      profile("Plan A"),
      profile("P".repeat(120), [timetable("N".repeat(120), OTHER)]),
    ],
  });
  await openAdd(app);
  const name = app.dialog.getByText("N".repeat(120), { exact: true });
  const dialog = (await app.dialog.boundingBox())!;
  const box = (await name.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(dialog.x + dialog.width);
  expect(box.height).toBeGreaterThan(30);
  const sideways = await app.dialog.evaluate((one) =>
    [one, ...one.querySelectorAll("*")].some(
      (part) =>
        part.scrollWidth > part.clientWidth + 1 &&
        ["auto", "scroll"].includes(getComputedStyle(part).overflowX) &&
        part.clientWidth > 0,
    ),
  );
  expect(sideways).toBe(false);
});

test.describe("a folder of the catalog with a long name", () => {
  const folder = "O".repeat(120);
  test.use({ catalog: { [`timetables/${folder}/BEI3.timetable`]: OTHER } });

  test("wraps", async ({ app }) => {
    await app.open({ profiles: EMPTY });
    await openAdd(app);
    const heading = app.dialog.getByText(`Katalog · ${folder}`);
    const { height, right } = await heading.evaluate((one) => ({
      height: one.clientHeight,
      right: one.scrollWidth - one.clientWidth,
    }));
    expect(height).toBeGreaterThan(30);
    expect(right).toBeLessThanOrEqual(0);
  });
});

test.describe("an update with long names", () => {
  const long = "U".repeat(120);
  const path = `${long}/${long}.timetable`;
  test.use({ catalog: { [`timetables/${path}`]: [subject(long, {})] } });

  test("wraps them in its dialog", async ({ app }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable(long, OTHER, { origin: { kind: "catalog", path } }),
        ]),
      ],
    });
    await app.openPanel("Gruppen");
    await app.press(app.button(`Aktualisierung für ${long} verfügbar`));
    await expect(app.dialog.getByText(/^TI:SU/)).toBeVisible();
    const cut = await app.dialog.evaluate((dialog) => {
      const { right } = dialog.getBoundingClientRect();
      return [dialog, ...dialog.querySelectorAll("*")]
        .filter(
          (one) =>
            one.getBoundingClientRect().right > right + 1 ||
            (one.clientWidth > 1 && one.scrollWidth > one.clientWidth + 1),
        )
        .map((one) => one.textContent);
    });
    expect(cut).toEqual([]);
  });
});

test("a new profile: the name has the focus on a computer, on a phone no keyboard comes up", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await openProfiles(app, "Plan A");
  await app.press(app.button("Neues Profil", app.dialog));
  await expect(nameField(app)).toBeVisible();
  if (app.phone) await expect(nameField(app)).not.toBeFocused();
  else await expect(nameField(app)).toBeFocused();
});
