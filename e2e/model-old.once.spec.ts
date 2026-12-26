import { expect, test, WITHOUT_MOTION, type App } from "./app";
import {
  BEI3,
  CATALOG,
  DATES,
  profile,
  SUBJECTS,
  timetable,
  type Profile,
} from "./data";
import { catalogRead } from "./data-tools";
import { openProfiles, storedProfiles } from "./groups";
import { expectStored, reference } from "./model";
import { storage } from "./start";

// Whole storages as released versions left them. Who has one goes on without noticing anything.

test.use(WITHOUT_MOTION);

type Texts = Record<string, string>;
const old = reference<Texts, unknown>("storage-old");
const FIRST_VISIT = old("v2.3.0, a first visit").given;
const LINK = old("v2.3.0, a link was imported, some of its classes off").given;
const USED = old(
  "v2.3.0, with notes, an update refused, the catalog frozen, own dates",
).given;
const FIRST_RELEASE = old("the first release, which had no notes").given;
const RETIRED = old("keys that no release reads any more").given;

const PATH = "timetables/EI/BEI3.timetable";
/** The catalog whose update of BEI3 was refused */
const REFUSED = { ...CATALOG, [PATH]: SUBJECTS.slice(1) };

const open = (app: App, raw: Texts) => app.open({ dates: null, raw });
const profileMenu = (app: App, name: string) =>
  app.button(`${name}: Profil wechseln und exportieren`);
const offer = (app: App) => app.button("Aktualisierung für BEI3 verfügbar");

/** Without the copies of the catalog, which may be written anew, and a key that is given up */
const kept = ({
  "tt.catalog.v1": _,
  "tt.notesstrip.v1": __,
  ...texts
}: Texts) => texts;

for (const [what, texts, catalog] of [
  ["v2.3.0, with a link imported", LINK, CATALOG],
  ["v2.3.0, with something of everything", USED, REFUSED],
  ["the first release", FIRST_RELEASE, REFUSED],
  ["before the first release", RETIRED, REFUSED],
] as const)
  test.describe(`a storage of ${what}`, () => {
    test.use({ catalog });

    test("shows its profile with the classes that were on, and stays as it is", async ({
      app,
      page,
    }) => {
      await open(app, texts);
      for (const start of ["first", "second"]) {
        await test.step(`${start} start`, async () => {
          await expect(profileMenu(app, "Profil 2")).toBeVisible();
          for (const name of ["MA3 Ue · 2.1", "MA3 Ue · 2.2", "PHY Pr · 2.1"])
            await expect(app.block(name)).toBeVisible();
          for (const name of ["MA3 SU", "PHY SU", "PHY Pr · 2.2"])
            await expect(app.block(name)).toHaveCount(0);
          await app.openPanel("Gruppen");
          await catalogRead(app);
          await expect(offer(app)).toHaveCount(0);
          expect(kept(await storage(page))).toEqual(kept(texts));
          await page.reload();
        });
      }
    });
  });

test.describe("a storage of v2.3.0", () => {
  test.use({ catalog: CATALOG });

  test("after a first visit alone is a first visit still", async ({
    app,
    page,
  }) => {
    await open(app, FIRST_VISIT);
    await expect(
      page.getByRole("heading", { name: "Willkommen bei Zeiteisen" }),
    ).toBeVisible();
    await catalogRead(app);
    expect(kept(await storage(page))).toEqual(kept(FIRST_VISIT));
  });

  test("gives the notes back, and goes on with them", async ({ app, page }) => {
    await open(app, USED);
    await app.openPanel("Notizen");
    await expect(app.notes).toContainText("Übungsblatt 3 bis Freitag");
    await app.notes.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(", „alles“\n- [ ] \\");
    await expectStored(
      app,
      "tt.notes.v1",
      '"Übungsblatt 3 bis Freitag, „alles“\\n- [ ] \\\\"',
    );
  });

  test("is written on in the same form, to the byte", async ({ app }) => {
    const text = LINK["tt.profiles.v1"];
    const profiles = JSON.parse(text) as Profile[];
    const write = async (
      { locked = false, off = [] as number[] },
      { more = [] as Profile[], active = "Profil 2" } = {},
    ) => {
      const [first, second] = structuredClone(profiles);
      second.locked = locked;
      for (const i of off)
        second.timetables[0].subjects.extra[i].enabled = false;
      const now = JSON.stringify([first, second, ...more]);
      await expectStored(app, "tt.profiles.v1", now);
      await expectStored(app, "tt.active.v1", JSON.stringify(active));
    };
    await open(app, LINK);
    await write({});
    await app.button("Profil gegen Änderungen sperren").click();
    await write({ locked: true });
    await app.button("Profil für Änderungen entsperren").click();
    await write({});
    await app.openPanel("Gruppen");
    await app.button("2.2").click();
    await write({ off: [4] });
    await openProfiles(app, "Profil 2");
    await app.button("Profil", app.dialog).click();
    await write({ off: [4] }, { active: "Profil" });
  });
});

test.describe("an update that was refused back then", () => {
  test.use({ catalog: { ...CATALOG, [PATH]: SUBJECTS.slice(2) } });

  test("gives way to the next one", async ({ app }) => {
    await open(app, USED);
    await app.openPanel("Gruppen");
    await expect(offer(app)).toBeVisible();
  });
});

test.describe("something broken in the storage", () => {
  test.use({ catalog: CATALOG });

  test("costs the one profile it is in, not the others", async ({ app }) => {
    const plan = (name: string) => profile(name, [BEI3]);
    const broken = structuredClone(plan("Kaputt"));
    (broken.timetables[0].subjects.subjects[0].kind as string[]) = ["XY"];
    await app.open({
      active: "Kaputt",
      raw: {
        "tt.profiles.v1": JSON.stringify([
          broken,
          plan("Plan A"),
          "nichts",
          { ...plan("plan a"), locked: true },
          plan("Plan B"),
        ]),
      },
    });
    await expect(profileMenu(app, "Plan A")).toBeVisible();
    await expect(app.block("MA3 SU")).toBeVisible();
    await openProfiles(app, "Plan A");
    await app.button("Plan B", app.dialog).click();
    await expect(profileMenu(app, "Plan B")).toBeVisible();
    await app.button("Profil gegen Änderungen sperren").click();
    await expect
      .poll(() => storedProfiles(app))
      .toEqual([plan("Plan A"), { ...plan("Plan B"), locked: true }]);
  });

  test("outside the profiles costs only its own key", async ({ app }) => {
    const broken = [
      "tt.locations.v1",
      "tt.degrees.v1",
      "tt.sources.v1",
      "tt.catalogmode.v1",
      "tt.catalogurl.v1",
      "tt.catalog.v1",
      "tt.width.groups.v1",
      "tt.width.notes.v1",
      "PARAGLIDE_LOCALE",
    ];
    await app.open({
      profiles: [profile("Plan A", [BEI3])],
      notes: "Übungsblatt 3",
      dates: null,
      raw: {
        "tt.dates.v1": JSON.stringify({ ...DATES, year: "2026" }),
        ...Object.fromEntries(broken.map((key) => [key, "{"])),
      },
    });
    await expect(app.block("MA3 SU")).toBeVisible();
    await app.openPanel("Notizen");
    await expect(app.notes).toContainText("Übungsblatt 3");
    await expectStored(app, "tt.dates.v1", JSON.stringify(DATES));
    await expect(app.toasts.getByRole("listitem")).toHaveCount(0);
  });

  test("a name that would be refused today stays until it is changed", async ({
    app,
  }) => {
    const plan = profile("Winter?", [
      timetable("Wahl: Kür", SUBJECTS.slice(0, 1)),
    ]);
    await app.open({ profiles: [plan] });
    await expect(profileMenu(app, "Winter?")).toBeVisible();
    await app.openPanel("Gruppen");
    await expect(
      app.page.getByText("Wahl: Kür", { exact: true }).first(),
    ).toBeVisible();
    await app.button("Profil gegen Änderungen sperren").click();
    await expect
      .poll(() => storedProfiles(app))
      .toEqual([{ ...plan, locked: true }]);
  });
});
