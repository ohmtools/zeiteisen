import { expect, test, type App } from "./app";
import { Editor } from "./classes";
import { CATALOG, profile, subject, timetable } from "./data";
import {
  catalogRead,
  file,
  FULL,
  FULL_BACKUP,
  leaveRoom,
  MISSING,
  OWN_DATES,
  PLAN_A,
  refuse,
  section,
  storedJson,
} from "./data-tools";
import { storage } from "./start";

const KEYS = [
  "tt.profiles.v1",
  "tt.active.v1",
  "tt.dates.v1",
  "tt.locations.v1",
  "tt.degrees.v1",
  "tt.sources.v1",
  "tt.catalogmode.v1",
  "tt.catalogurl.v1",
  "tt.notes.v1",
];

const OTHER = {
  v: 1,
  profiles: [profile("Neu", [timetable("NEU", [subject("RT", {})])], true)],
  active: "Neu",
  dates: OWN_DATES,
  locations: { locations: [] },
  degrees: [],
  sources: { dates: null, datesManual: true },
  catalogMode: "auto",
  catalogUrl: "https://catalog.example.org/catalog/",
  notes: "",
};

const question = (app: App) =>
  app.page.getByRole("alertdialog", { name: "Sicherung laden?" });

const choose = async (app: App, content: unknown) => {
  await app.upload(
    app.button("Sicherung laden…"),
    file("sicherung.backup", content),
  );
};

test("a backup whose reading takes long does not ask over a form that was opened since", async ({
  app,
  page,
}) => {
  const editor = new Editor(app);
  await app.open(FULL);
  await app.openSettings("Sicherung");
  // As from a cloud drive, which fetches the file first
  await page.evaluate(() => {
    const { arrayBuffer } = Blob.prototype;
    Blob.prototype.arrayBuffer = async function () {
      await new Promise((comes) =>
        addEventListener("file-comes", comes, { once: true }),
      );
      return arrayBuffer.call(this);
    };
  });
  await choose(app, FULL_BACKUP);
  await page.keyboard.press("Escape");
  await editor.edit(app.block("PHY SU"));
  await editor.write("Raum", "KA.5");
  await page.evaluate(() => dispatchEvent(new Event("file-comes")));
  const asks = question(app).waitFor({ timeout: 1000 });
  expect(
    await asks.then(
      () => "the question opens",
      () => "nothing opens",
    ),
  ).toBe("nothing opens");
  await expect(editor.field("Raum")).toHaveValue("KA.5");
});

test("a backup holds what belongs to the user, in its released form", async ({
  app,
}) => {
  await app.open(FULL);
  await app.openSettings("Sicherung");
  const backup = await app.download(app.button("Sicherung speichern"));
  expect(JSON.parse(backup.text)).toEqual(FULL_BACKUP);
  expect(backup.text).toBe(JSON.stringify(JSON.parse(backup.text), null, 2));
});

test("a backup holds a change that the browser refused to store", async ({
  app,
  page,
}) => {
  await app.open(FULL);
  await app.openPanel("Gruppen");
  await refuse(page, { write: ["*"] });
  await app.button("2.2").click();
  await expect(
    app.toasts.getByText(/^Dein Browser hat das Speichern abgelehnt/),
  ).toBeVisible();
  await app.openSettings("Sicherung");
  const backup = JSON.parse(
    (await app.download(app.button("Sicherung speichern"))).text,
  );
  const extra = PLAN_A.timetables[0].subjects.extra.length;
  expect(
    backup.profiles[0].timetables[0].subjects.extra.filter(
      ({ enabled }: { enabled: boolean }) => !enabled,
    ).length,
  ).toBeGreaterThan(0);
  expect(backup.profiles[0].timetables[0].subjects.extra).toHaveLength(extra);
});

test("before a backup replaces all, it says how much, and lets one save first", async ({
  app,
}) => {
  await app.open(FULL);
  await app.openSettings("Sicherung");
  await choose(app, OTHER);
  await expect(question(app)).toHaveAccessibleDescription(
    "Profile jetzt: 2, in der Sicherung: 1. Die Sicherung ersetzt Profile, Notizen, globale Termine, eigene Dateien und Katalog-Einstellungen.",
  );
  const first = await app.download(
    app.button("Erst aktuelle Sicherung speichern", question(app)),
  );
  expect(JSON.parse(first.text)).toEqual(FULL_BACKUP);
  await expect(question(app)).toBeVisible();
  await app.button("Abbrechen", question(app)).click();
  await expect(question(app)).toHaveCount(0);
  await expect(app.button("Sicherung laden…")).toBeFocused();
  expect(await app.stored("tt.notes.v1")).toBe('"Übungsblatt 3"');
});

const { notes: _, ...WITHOUT_NOTES } = FULL_BACKUP;

const BROKEN: Record<string, unknown> = {
  "that is cut off": JSON.stringify(FULL_BACKUP).slice(0, 900),
  "that is empty": "",
  "of another app": { profiles: [] },
  "of a later form": { ...FULL_BACKUP, v: 2 },
  "with one broken profile": {
    ...FULL_BACKUP,
    profiles: [PLAN_A, { name: "" }],
  },
  "with one broken class": {
    ...FULL_BACKUP,
    profiles: [
      profile("A", [timetable("T", [{ ...subject("X", {}), kind: ["XX"] }])]),
    ],
  },
  "with one profile name twice": {
    ...FULL_BACKUP,
    profiles: [profile("Plan"), profile("plan")],
  },
  "with one timetable name twice": {
    ...FULL_BACKUP,
    profiles: [profile("A", [timetable("T", []), timetable("t", [])])],
  },
  "with broken dates": {
    ...FULL_BACKUP,
    dates: { ...OWN_DATES, lectureEnd: "2026-10-01" },
  },
  "with an address the app cannot read": {
    ...FULL_BACKUP,
    catalogUrl: "javascript:alert(1)",
  },
  "with notes that are no text": { ...FULL_BACKUP, notes: 3 },
};

test("a file that is no whole backup is refused before any question", async ({
  app,
  page,
}) => {
  await app.open(FULL);
  await catalogRead(app).catch(() => {});
  await app.openSettings("Sicherung");
  const before = await storage(page);
  for (const [which, content] of Object.entries(BROKEN)) {
    await test.step(which, async () => {
      await choose(app, content);
      const message = app.toasts.getByText(
        "Das ist keine Sicherung dieser App, oder sie ist beschädigt. Nichts wurde geändert.",
      );
      await expect(message.first()).toBeVisible();
      await expect(question(app)).toHaveCount(0);
      expect(await storage(page)).toEqual(before);
    });
  }
});

test("a backup of an older version empties what it does not name", async ({
  app,
}) => {
  await app.open(FULL);
  await app.openSettings("Sicherung");
  const {
    locations: _locations,
    degrees: _degrees,
    catalogMode: _mode,
    catalogUrl: _url,
    ...old
  } = WITHOUT_NOTES;
  await choose(app, old);
  await app.button("Laden und ersetzen").click();
  await expect.poll(() => app.stored("tt.notes.v1")).toBe('""');
  await expect(app.block("PHY SU")).toBeVisible();
  expect(await storedJson(app, "tt.locations.v1")).toBeNull();
  expect(await storedJson(app, "tt.degrees.v1")).toEqual([]);
  expect(await storedJson(app, "tt.catalogmode.v1")).toBe("auto");
});

test("whichever part the browser refuses, all of the data stays as it was", async ({
  app,
  page,
}) => {
  test.slow();
  for (const key of KEYS)
    await test.step(key, async () => {
      await app.open(FULL);
      await app.openSettings("Sicherung");
      const { "tt.catalog.v1": _, ...before } = await storage(page);
      await refuse(page, { write: [key] });
      await choose(app, OTHER);
      await app.button("Laden und ersetzen").click();
      await expect(
        app.toasts.getByText(/Es wurde nichts geändert/),
      ).toBeVisible();
      const { "tt.catalog.v1": __, ...after } = await storage(page);
      expect(after).toEqual(before);
    });
});

test("a backup that fits once the old data has gone is loaded, however full the storage", async ({
  app,
  page,
}) => {
  await app.open({ ...FULL, notes: "abc ".repeat(5_000) });
  await expect(app.block("PHY SU")).toBeVisible();
  await expect.poll(() => app.stored("tt.catalog.v1")).not.toBeNull();
  await app.openSettings("Sicherung");
  await leaveRoom(page, 500);
  const long = subject("RT", { note: "y".repeat(10_000) });
  await choose(app, {
    ...FULL_BACKUP,
    profiles: [profile("Neu", [timetable("NEU", [long])])],
    active: "Neu",
    notes: "",
  });
  await app.button("Laden und ersetzen").click();
  await expect(app.block("RT SU")).toBeVisible();
});

test("a second tab does not call a backup's dates an update of the catalog", async ({
  app,
  context,
}) => {
  const from = (hash: string) => ({
    dates: { path: "dates.json", hash },
    datesManual: false,
  });
  await app.open({
    ...FULL,
    raw: { "tt.sources.v1": JSON.stringify(from("old")) },
  });
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  await expect(other.page.getByText("Rückmeldung").first()).toBeVisible();
  await app.openSettings("Sicherung");
  await choose(app, {
    ...FULL_BACKUP,
    dates: OWN_DATES,
    sources: from("new"),
  });
  await app.button("Laden und ersetzen").click();
  await expect(other.page.getByText("Eigener Tag").first()).toBeVisible();
  await expect(other.toasts.getByText(/Globale Termine/)).toHaveCount(0);
});

test.describe("the catalog's copies", () => {
  test.use({ catalog: CATALOG, expectedErrors: MISSING });

  test("stay with a backup of the same catalog, and go with one that ignores it", async ({
    app,
    context,
  }) => {
    await app.open(FULL);
    await catalogRead(app);
    await context.route("**/catalog/**", (route) => route.abort());
    await app.openSettings("Sicherung");
    await choose(app, { ...FULL_BACKUP, notes: "a" });
    await app.button("Laden und ersetzen").click();
    await expect.poll(() => app.stored("tt.notes.v1")).toBe('"a"');
    await expect(app.block("PHY SU")).toBeVisible();
    await catalogRead(app);

    await app.openSettings("Sicherung");
    await choose(app, { ...FULL_BACKUP, notes: "b", catalogMode: "ignore" });
    await app.button("Laden und ersetzen").click();
    await expect.poll(() => app.stored("tt.notes.v1")).toBe('"b"');
    await expect
      .poll(() => storedJson(app, "tt.catalog.v1"))
      .toEqual({ index: null, files: {} });
  });
});

test("the picker offers backups only, and the row that saves is told apart from the one that loads", async ({
  app,
  page,
}) => {
  await app.open(FULL);
  await app.openSettings("Allgemein");
  await section(app, "Sicherung");
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    app.button("Sicherung laden…").click(),
  ]);
  expect(chooser.isMultiple()).toBe(false);
  expect(await chooser.element().getAttribute("accept")).toBe(".backup");
  await expect(
    page.getByText(
      "Eine Sicherung enthält deine Profile, Notizen, globalen Termine, eigenen Dateien und Katalog-Einstellungen.",
    ),
  ).toBeVisible();
});
