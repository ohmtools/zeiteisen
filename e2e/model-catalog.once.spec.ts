import { expect, test, WITHOUT_MOTION, type App } from "./app";
import {
  DATES,
  hashOf,
  profile,
  subject,
  SUBJECTS,
  timetable,
  type CatalogFiles,
} from "./data";
import { serve } from "./data-tools";
import { storedProfiles } from "./groups";
import { serveRaw } from "./model";

// Catalogs of others are read by every version: their addresses, and what an index may hold.

test.use(WITHOUT_MOTION);

const openPicker = async (app: App, catalogUrl?: string) => {
  await app.open({
    profiles: [profile("Plan A"), profile("Plan B")],
    dates: null,
    catalogUrl,
  });
  await app.openPanel("Gruppen");
  await app.button("Stundenpläne hinzufügen").first().click();
  await expect(app.button("Hinzufügen", app.dialog)).toBeVisible();
};

test("a file is asked for by its path, with every sign written out that means something in an address", async ({
  app,
  context,
}) => {
  const paths = {
    "a b/#1 100%?": "a%20b/%231%20100%25%3F",
    "Übung+B&c=d": "%C3%9Cbung%2BB%26c%3Dd",
  };
  const files: CatalogFiles = Object.fromEntries(
    Object.keys(paths).map((path) => [
      `timetables/${path}.timetable`,
      [subject(path, {})],
    ]),
  );
  // Without a / at its end
  const url = "https://katalog.example.org/meiner/catalog";
  await serve(context, files, `${url}/**`);
  const asked: string[] = [];
  context.on("request", (request) => {
    if (request.url().startsWith("https://katalog")) asked.push(request.url());
  });
  await openPicker(app, url);
  for (const name of ["#1 100%?", "Übung+B&c=d"])
    await app.dialog.getByRole("checkbox", { name }).click();
  await app.button("Hinzufügen", app.dialog).click();
  await expect(app.dialog).toHaveCount(0);
  expect([...new Set(asked)].sort()).toEqual([
    `${url}/index.json`,
    ...Object.values(paths)
      .map((path) => `${url}/timetables/${path}.timetable`)
      .sort(),
  ]);
  const [{ timetables }] = await storedProfiles(app);
  expect(timetables.map(({ name, origin }) => [name, origin])).toEqual([
    ["#1 100%-", { kind: "catalog", path: "a b/#1 100%?.timetable" }],
    ["Übung+B&c=d", { kind: "catalog", path: "Übung+B&c=d.timetable" }],
  ]);
});

test.describe("an index", () => {
  const good = {
    path: "timetables/EI/BEI3.timetable",
    kind: "timetables",
    hash: hashOf(SUBJECTS),
  };
  const files = { [good.path]: SUBJECTS, "dates.json": DATES };

  test("with entries that are wrong, or of a later version, still offers the others", async ({
    app,
    context,
  }) => {
    await serveRaw(
      context,
      {
        version: 1,
        generated: "heute",
        more: true,
        files: [
          null,
          { path: "rooms.json", kind: "rooms", hash: "abc" },
          { path: "timetables/Ohne.timetable", kind: "timetables" },
          {
            ...good,
            path: "timetables/Gestern.timetable",
            modified: "gestern",
          },
          { path: "BEI9.timetable", kind: "timetables", hash: "abc" },
          { ...good, modified: "2026-10-01T08:00:00.000Z", size: 3 },
        ],
      },
      files,
    );
    await openPicker(app);
    await expect(app.dialog.getByRole("listitem")).toHaveText([/^BEI3/]);
    await app.dialog.getByRole("checkbox", { name: "BEI3" }).click();
    await app.button("Hinzufügen", app.dialog).click();
    await expect
      .poll(async () => (await storedProfiles(app))[0].timetables)
      .toEqual([
        timetable("BEI3", SUBJECTS, {
          origin: { kind: "catalog", path: "EI/BEI3.timetable" },
        }),
      ]);
  });

  for (const [what, index] of [
    ["of version 2", { version: 2, files: [good] }],
    ["without a version", { files: [good] }],
    ["that is a page", "<!doctype html>"],
  ] as const)
    test(`${what} counts as no catalog`, async ({ app, context }) => {
      await serveRaw(context, index, files);
      await openPicker(app);
      await expect(
        app.dialog.getByText(
          "Noch keine Stundenpläne zur Auswahl. Lade hier einen hoch.",
        ),
      ).toBeVisible();
      await expect(app.dialog.getByRole("listitem")).toHaveCount(0);
      expect(await app.stored("tt.dates.v1")).toBeNull();
    });
});
