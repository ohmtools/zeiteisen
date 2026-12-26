import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { profile, type Profile, type Subject, type Timetable } from "./data";
import { importDialog, openProfileMenu, serve } from "./data-tools";
import { storedProfiles } from "./groups";
import { reference, serveRaw } from "./model";

// Links go round for years: what a version copies, every later one has to open.

test.use(WITHOUT_MOTION);

const written = reference<Profile, { url: string } | null>("links-written");
const imported = reference<
  {
    link: string;
    profiles: Profile[];
    catalog: Record<string, { listed: string; answers: Subject[] | null }>;
  },
  { timetables: Timetable[]; missing: string[] }
>("links-imported");

test.describe("the link that is copied", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  for (const name of [
    "a timetable, all classes on",
    "a class off",
    "all classes off",
    "the order in the timetable does not count",
    "a timetable without classes",
    "three timetables in the profile's order",
    "the same content twice",
  ])
    test(`${name}: is the same as ever`, async ({
      app,
      context,
      page,
      baseURL,
    }) => {
      const { given, expected } = written(name);
      await serve(
        context,
        Object.fromEntries(
          given.timetables.map(({ name, subjects }) => [
            `timetables/${name}.timetable`,
            subjects.subjects,
          ]),
        ),
      );
      await app.open({ profiles: [given] });
      await expect
        .poll(() => app.stored("tt.catalog.v1"), "the catalog was read")
        .toContain('"kind":"timetables"');
      await openProfileMenu(app, given.name);
      await app
        .button("Link", page.getByRole("group", { name: "Export" }))
        .click();
      await expect(app.toasts.getByText("Link kopiert.")).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        expected!.url.replace("https://plan.example.org", baseURL!),
      );
    });
});

test.describe("a link that is opened", () => {
  const PLAN = profile("Vorher");
  const openLink = async (app: App, name: string) => {
    const { given, expected } = imported(name);
    await serveRaw(
      app.page.context(),
      {
        version: 1,
        files: Object.entries(given.catalog).map(([path, { listed }]) => ({
          path,
          kind: "timetables",
          hash: listed,
        })),
      },
      Object.fromEntries(
        Object.entries(given.catalog).flatMap(([path, { answers }]) =>
          answers ? [[path, answers]] : [],
        ),
      ),
    );
    await app.open(
      { profiles: [PLAN, ...given.profiles], active: PLAN.name },
      `/s/${given.link}`,
    );
    await expect(importDialog(app)).toBeVisible();
    return { ...given, ...expected };
  };

  for (const name of [
    "from the catalog",
    "from the catalog, a class off",
    "in the order of the link",
    "the same content twice gets two names",
    "two of the same name",
    "a file whose name cannot be a name",
    "bits beyond the last class do not count",
    "the empty timetable",
  ])
    test(`${name}: brings exactly these timetables`, async ({ app }) => {
      const { timetables } = await openLink(app, name);
      await app.button("Importieren", importDialog(app)).click();
      await expect(importDialog(app)).toHaveCount(0);
      await expect
        .poll(async () => (await storedProfiles(app)).at(-1)?.timetables)
        .toEqual(timetables);
    });

  for (const name of [
    "a selection cut off: missing",
    "a selection for more classes: missing",
    "a selection of one letter: missing",
  ])
    test(`${name}, rather than classes nobody chose`, async ({ app }) => {
      await openLink(app, name);
      await app.button("Importieren", importDialog(app)).click();
      await expect(
        app.toasts.getByText("1 Stundenplan konnte nicht importiert werden."),
      ).toBeVisible();
      expect(await storedProfiles(app)).toEqual([PLAN]);
    });
});
