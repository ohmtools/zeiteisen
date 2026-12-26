import type { Locator } from "@playwright/test";

import { expect, test, type App } from "./app";
import {
  CATALOG,
  DEGREE,
  LOCATIONS,
  profile,
  subject,
  timetable,
} from "./data";
import {
  catalogRead,
  FULL_BACKUP,
  importDialog,
  linkTo,
  openImport,
  OWN_DATES,
  PLAN_A,
} from "./data-tools";
import { storage } from "./start";

const CLASSES = [subject("Übertragung", {})];
const PROFILE = [timetable("Übungen", CLASSES)];
const [DATE] = OWN_DATES.events;

type Way = {
  file: string;
  content: unknown;
  /** Up to the button that asks for the file */
  open: (app: App) => Promise<Locator>;
  message: string;
};

const inSettings = (section: string, button: string) => async (app: App) => {
  await app.openSettings(section);
  return app.button(button);
};

const ways: Record<string, Way> = {
  "a timetable to add": {
    file: "Neu.timetable",
    content: CLASSES,
    open: async (app) => {
      await app.openPanel("Gruppen");
      await app.button("Stundenpläne hinzufügen").first().click();
      return app.button("Datei hochladen…", app.dialog);
    },
    message: "Neu.timetable: kann nicht gelesen werden.",
  },
  "a timetable that a link misses": {
    file: "Verloren.timetable",
    content: CLASSES,
    open: async (app) => {
      await openImport(app, "Plan A");
      const link = importDialog(app).getByLabel("Link", { exact: true });
      await link.fill(linkTo(CLASSES));
      await link.press("Enter");
      return app.button("Dateien hochladen", importDialog(app));
    },
    message: "Verloren.timetable: kann nicht gelesen werden.",
  },
  "a profile": {
    file: "Von Mia.profile",
    content: PROFILE,
    open: async (app) => {
      await openImport(app, "Plan A");
      return app.button("Profildatei wählen…");
    },
    message: "Kein gültiger Link und keine gültige Profildatei.",
  },
  dates: {
    file: "termine.json",
    content: {
      ...OWN_DATES,
      events: [{ ...DATE, title: { de: "Prüfungen", en: "Exams" } }],
    },
    open: inSettings("Eigene Dateien", "Termine laden…"),
    message: "termine.json: kann nicht gelesen werden.",
  },
  locations: {
    file: "orte.json",
    content: LOCATIONS,
    open: inSettings("Eigene Dateien", "Standorte laden…"),
    message: "orte.json: kann nicht gelesen werden.",
  },
  "a degree program": {
    file: "B-X.degree",
    content: {
      subjects: [
        {
          ...DEGREE.subjects[0],
          name: { de: "Übertragungstechnik", en: "Transmission" },
        },
      ],
    },
    open: inSettings("Eigene Dateien", "Studiengänge laden…"),
    message: "B-X.degree: kann nicht gelesen werden.",
  },
  "a backup": {
    file: "sicherung.backup",
    content: FULL_BACKUP,
    open: inSettings("Sicherung", "Sicherung laden…"),
    message:
      "Das ist keine Sicherung dieser App, oder sie ist beschädigt. Nichts wurde geändert.",
  },
  notes: {
    file: "notizen.txt",
    content: "Übungsblatt 3",
    open: async (app) => {
      await app.openPanel("Notizen");
      return app.button("Notizen aus einer Textdatei hochladen");
    },
    message: "notizen.txt: Keine Textdatei (UTF-8).",
  },
};

test.use({ catalog: CATALOG });

test.describe("a file with broken letters is refused, nothing changes", () => {
  for (const [what, { file, content, open, message }] of Object.entries(ways))
    test(what, async ({ app, page }) => {
      await app.open({ profiles: [PLAN_A, profile("Plan B")] });
      await catalogRead(app);
      const button = await open(app);
      const before = await storage(page);
      await app.upload(button, {
        name: file,
        text: Buffer.from(JSON.stringify(content), "latin1"),
      });
      await expect(page.getByText(message)).toBeVisible();
      expect(await storage(page)).toEqual(before);
    });
});

test("a file in UTF-16 with a mark at its start is taken", async ({ app }) => {
  await app.open({ profiles: [PLAN_A] });
  await openImport(app, "Plan A");
  await app.upload(app.button("Profildatei wählen…"), {
    name: "Von Mia.profile",
    text: Buffer.from(`\ufeff${JSON.stringify(PROFILE)}`, "utf16le"),
  });
  await expect(
    app.toasts.getByText("Profil „Von Mia“ importiert."),
  ).toBeVisible();
  expect(await app.stored("tt.profiles.v1")).toContain("Übertragung");
});
