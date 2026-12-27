import { expect, test, WITHOUT_MOTION, type App } from "./app";
import {
  profile,
  subject,
  timetable,
  weekly,
  type Stored,
  type Subject,
} from "./data";
import { storedProfiles } from "./groups";
import { reference } from "./model";

test.use(WITHOUT_MOTION);

const read = reference<
  { file: string; text: string },
  { name: string; classes: Subject[] }
>("timetable-files");

const openPicker = async (app: App, stored: Stored = {}) => {
  await app.open({
    profiles: [profile("Plan A"), profile("Plan B")],
    ...stored,
  });
  await app.openPanel("Gruppen");
  await app.button("Stundenpläne hinzufügen").first().click();
  await expect(app.button("Hinzufügen", app.dialog)).toBeVisible();
};

test("what a file may be lets the timetable in, put right", async ({ app }) => {
  const names = [
    "only what has to be there",
    "every field",
    "unknown fields are left out",
    "single dates are sorted, those listed twice left out",
    "a byte order mark",
    "a name that is no file name is made one",
    "a reserved name",
    "a name of dots",
  ];
  for (const name of names) {
    const { given, expected } = read(name);
    await test.step(name, async () => {
      await app.page.goto("about:blank");
      await openPicker(app);
      await app.upload(app.button("Datei hochladen…", app.dialog), {
        name: given.file,
        text: given.text,
      });
      await app.button("Hinzufügen", app.dialog).click();
      await expect
        .poll(async () => (await storedProfiles(app))[0].timetables)
        .toEqual([timetable(expected.name, expected.classes)]);
    });
  }
});

const six: unknown[] = [
  subject("MA3", { repeat: weekly("monday", "A", "09:30–08:00") }),
  subject("PHY", { group: "2.3" }),
  subject("a',b", {}),
  { ...subject("E1", {}), kind: "SU" },
  { ...subject("E2", {}), kind: "SU" },
  { ...subject("E3", {}), kind: "SU" },
];

for (const [language, texts] of Object.entries({
  de: {
    settings: {},
    panel: "Gruppen",
    add: "Stundenpläne hinzufügen",
    upload: "Datei hochladen…",
    unreadable: "Leer.timetable: kann nicht gelesen werden.",
    wrong:
      "Falsch.timetable: entspricht nicht dem erwarteten Stundenplan-Format:",
    lines: [
      '[0] ("MA3").repeat.endTime: muss nach startTime liegen',
      '[1] ("PHY").group: index darf nicht größer als category sein',
      "[2] (\"a',b\").name: darf kein ' direkt vor , ] oder } enthalten",
    ],
    more: "…und 1 weitere",
  },
  en: {
    settings: { raw: { PARAGLIDE_LOCALE: "en" } },
    panel: "Groups",
    add: "Add timetables",
    upload: "Upload file…",
    unreadable: "Leer.timetable: cannot be read.",
    wrong: "Falsch.timetable: does not match the expected timetable format:",
    lines: [
      '[0] ("MA3").repeat.endTime: must be after startTime',
      '[1] ("PHY").group: index must not be greater than category',
      "[2] (\"a',b\").name: must not contain ' right before , ] or }",
    ],
    more: "…and 1 more",
  },
}))
  test(`a refused file says where it is wrong and why, five times at most: ${language}`, async ({
    app,
    page,
  }) => {
    await app.open({
      profiles: [profile("Plan A"), profile("Plan B")],
      ...texts.settings,
    });
    await app.button(texts.panel).click();
    await app.button(texts.add).first().click();
    await app.upload(
      app.button(texts.upload, app.dialog),
      { name: "Leer.timetable", text: "" },
      { name: "Falsch.timetable", text: JSON.stringify(six) },
    );
    await expect(app.dialog.getByText(texts.unreadable)).toBeVisible();
    await expect(app.dialog.getByText(texts.wrong)).toBeVisible();
    for (const line of [...texts.lines, texts.more])
      await expect(app.dialog.getByText(line)).toBeVisible();
    for (const [i, name] of ["E1", "E2", "E3"].entries())
      await expect(
        app.dialog.getByText(`[${i + 3}] ("${name}").kind: `),
      ).toHaveCount(i < 2 ? 1 : 0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  });

// Whoever cuts a text at a number of characters cuts an emoji in two: JSON can hold the half.
test("a file with half an emoji is taken or refused, and the app goes on", async ({
  app,
}) => {
  await openPicker(app);
  await app.upload(app.button("Datei hochladen…", app.dialog), {
    name: "Halb.timetable",
    text: JSON.stringify([subject("Projekt \ud83d", {})]),
  });
  const refused = app.dialog.getByText(/^Halb\.timetable: /);
  const taken = app.dialog.getByRole("checkbox", { name: /^Halb/ });
  await expect(refused.or(taken)).toBeVisible();
});
