import { expect, test, type App } from "./app";
import {
  CATALOG,
  dated,
  profile,
  subject,
  SUBJECTS,
  timetable,
  weekly,
  type Profile,
  type Stored,
} from "./data";
import { MISSING, PLAN_A, popup, serve } from "./data-tools";
import { openProfiles } from "./groups";

const origin = { kind: "catalog", path: "EI/BEI3.timetable" } as const;
const FROM_CATALOG = timetable("BEI3", SUBJECTS, { origin });
const MINE = timetable("Meiner", SUBJECTS.slice(1));
const EDITED = timetable("Geändert", [subject("X", {})], { origin });

const exports = (app: App) => app.page.getByRole("group", { name: "Export" });
const link = (app: App) => app.button("Link", exports(app));
const calendar = (app: App) => app.button(".ics", exports(app));
const file = (app: App) => app.button(".profile", exports(app));
const warning = (app: App) => popup(app, "Diese Stundenpläne mitschicken");
const range = (app: App) => popup(app, "Kalender exportieren");
const toast = (app: App, text: string | RegExp) =>
  expect(app.toasts.getByText(text)).toBeVisible();

const open = async (app: App, one: Profile, stored: Stored = {}) => {
  await app.open({ profiles: [one, profile("Andere")], ...stored });
  await openProfiles(app, one.name);
};

test.use({ catalog: CATALOG });

test.describe("the link", () => {
  test("goes without a question where the catalog has all of it", async ({
    app,
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(app, profile("Plan A", [FROM_CATALOG]));
    await link(app).click();
    await toast(app, "Link kopiert.");
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toMatch(
      new RegExp(`^${new URL("/s/", page.url()).href}#t=[\\w-]{8}&v=1$`),
    );
    await expect(app.button("Kopiert", exports(app))).toBeVisible();
    await expect(link(app)).toBeVisible();
  });

  test("warns of every timetable the catalog does not have like that, with its file", async ({
    app,
  }) => {
    await open(app, profile("Plan A", [FROM_CATALOG, MINE, EDITED]));
    await link(app).click();
    await expect(warning(app)).toHaveAccessibleDescription(
      /^Diese Stundenpläne lassen sich über den Link allein nicht öffnen/,
    );
    await expect(warning(app).getByRole("listitem")).toHaveText([
      /^Meiner/,
      /^Geändert/,
    ]);
    await app.button("Abbrechen", warning(app)).click();
    await expect(warning(app)).toHaveCount(0);
    await expect(app.toasts.getByText("Link kopiert.")).toHaveCount(0);
  });

  test("warns of every timetable at all with a catalog address of one's own", async ({
    app,
    context,
  }) => {
    const url = "https://catalog.example.org/catalog/";
    await serve(context, CATALOG, `${url}**`);
    await open(app, profile("Plan A", [FROM_CATALOG]), { catalogUrl: url });
    await link(app).click();
    await expect(warning(app)).toHaveAccessibleDescription(
      /^Der Link enthält deine eigene Katalog-URL nicht\./,
    );
    await expect(warning(app).getByRole("listitem")).toHaveText([/^BEI3/]);
  });

  test("is not offered for a profile without timetables", async ({ app }) => {
    await app.open({
      profiles: [profile("Leer"), profile("Plan A", [MINE])],
      active: "Leer",
    });
    await openProfiles(app, "Leer");
    await expect(link(app)).toBeDisabled();
    await expect(file(app)).toBeEnabled();
  });

  test("gives way to the file where it would be too long", async ({ app }) => {
    const many = Array.from({ length: 160 }, (_, i) =>
      timetable(`T${i}`, [subject(`F${i}`, {})]),
    );
    await open(app, profile("Plan A", many));
    await expect(link(app)).toBeDisabled();
    await expect(
      popup(app, "Profile").getByText(
        "Die Auswahl ist zu lang für einen Link. Lade stattdessen die Profildatei herunter.",
      ),
    ).toBeVisible();
  });

  test("that cannot be copied says so", async ({ app, page }) => {
    await open(app, profile("Plan A", [FROM_CATALOG]));
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("no"));
    });
    await link(app).click();
    await toast(app, "Link konnte nicht kopiert werden.");
    await expect(link(app)).toBeVisible();
  });
});

test("a locked profile can be taken out in every form", async ({ app }) => {
  await open(app, { ...PLAN_A, locked: true });
  await expect(link(app)).toBeEnabled();
  expect((await app.download(calendar(app))).name).toBe("Plan A.ics");
  const out = await app.download(file(app));
  await toast(app, "Profildatei gespeichert.");
  expect(JSON.parse(out.text)).toEqual(
    PLAN_A.timetables.map(({ rejected: _, ...rest }) => rest),
  );
});

test.describe("the calendar", () => {
  test("spans the lecture period without a question", async ({ app }) => {
    await open(app, PLAN_A);
    const { text } = await app.download(calendar(app));
    await toast(app, /^\d+ Kalendereinträge gespeichert\.$/);
    const starts = [...text.matchAll(/^DTSTART:(\d{8})T/gm)]
      .map(([, day]) => day)
      .sort();
    expect([starts[0], starts.at(-1)]).toEqual(["20261005", "20270121"]);
    await expect(range(app)).toHaveCount(0);
  });

  test("pressed again before its code is there is one file", async ({
    app,
    context,
  }) => {
    const code = "**/assets/save-calendar*.js";
    const { promise: comes, resolve: letGo } = Promise.withResolvers<void>();
    await context.route(code, async (route) => {
      await comes;
      await route.continue();
    });
    await open(app, PLAN_A);
    let files = 0;
    app.page.on("download", () => files++);
    const asked = app.page.waitForRequest(code);
    await calendar(app).press("Enter");
    await asked;
    await calendar(app).press("Enter");
    letGo();
    const said = app.toasts.getByText(/^\d+ Kalendereinträge gespeichert\.$/);
    await expect(said.first()).toBeVisible();
    await expect(said).toHaveCount(1);
    expect(files).toBe(1);
  });

  test("names the classes that have no date and are not in it", async ({
    app,
  }) => {
    await open(
      app,
      profile("Plan A", [
        timetable("T", [
          subject("MA3", {}),
          subject("BLO", { repeat: weekly("other", "A", "08:00–09:30") }),
        ]),
      ]),
    );
    await app.download(calendar(app));
    await toast(
      app,
      "1 Lehrveranstaltung hat keinen festen Wochentag und fehlt in der Datei.",
    );
    await toast(app, /^Block, n\. V\. oder Samstag: BLO/);
  });

  test("with nothing in it is no file but a message", async ({ app }) => {
    const past = subject("ALT", { repeat: dated(["2025-01-07"]) });
    await open(app, profile("Plan A", [timetable("T", [past])]), {
      dates: null,
      raw: { "tt.catalogmode.v1": '"ignore"' },
    });
    await calendar(app).click();
    await app.button("Exportieren", range(app)).click();
    await toast(app, "In diesem Zeitraum gibt es nichts zu exportieren.");
  });

  test("asks for the period where no dates are loaded: from today, four months", async ({
    app,
  }) => {
    await open(app, PLAN_A, {
      dates: null,
      raw: { "tt.catalogmode.v1": '"ignore"' },
    });
    await calendar(app).click();
    const start = range(app).getByLabel("Beginn");
    const end = range(app).getByLabel("Ende");
    const confirm = app.button("Exportieren", range(app));
    await expect(start).toHaveValue("2026-10-21");
    await expect(end).toHaveValue("2027-02-21");
    await end.fill("2026-10-20");
    await expect(end).toHaveAttribute("aria-invalid", "true");
    await expect(end).toHaveAccessibleDescription(
      "Das Ende liegt vor dem Beginn.",
    );
    await expect(confirm).toBeDisabled();
    await end.fill("");
    await expect(confirm).toBeDisabled();
    await end.fill("2026-10-21");
    let files = 0;
    app.page.on("download", () => files++);
    await confirm.dblclick();
    await expect(range(app)).toHaveCount(0);
    await toast(app, "1 Kalendereintrag gespeichert.");
    expect(files).toBe(1);
  });
});

test.describe("in a browser without a clipboard", () => {
  test.use({ expectedErrors: MISSING });

  test("the link says that it could not be copied", async ({ app, page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await open(app, profile("Plan A", [FROM_CATALOG]));
    await link(app).click();
    await toast(app, "Link konnte nicht kopiert werden.");
  });
});
