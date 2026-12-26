import { expect, test as base, WITHOUT_MOTION, type App } from "./app";
import {
  Editor,
  FROM_CATALOG,
  hasFocusIn,
  isInSight,
  REPEATS,
  storedClasses,
} from "./classes";
import {
  BEI3,
  CATALOG,
  dated,
  profile,
  subject,
  timetable,
  weekly,
} from "./data";
import { details } from "./grid";
import { panel } from "./groups";

const test = base.extend<{ editor: Editor }>({
  editor: async ({ app }, provide) => provide(new Editor(app)),
});

const LONG = "Donaudampfschifffahrtsgesellschaft".repeat(3);

const widerThanItself = (editor: Editor) =>
  editor.app.page.evaluate(
    () =>
      [
        ...document.querySelectorAll(
          // A checkbox is wider than it looks, for fingers.
          "[role=dialog], [role=alertdialog], button:not([role=checkbox])",
        ),
      ].filter(
        (one) =>
          one.closest("[role=dialog], [role=alertdialog]") &&
          one.scrollWidth > one.clientWidth + 1,
      ).length,
  );

test("a class is added, edited, deleted and brought back", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  await editor.write("Fach", "LAB");
  await editor.press("Praktikum");
  await editor.press("Vorlesung");
  await editor.write("Gruppe", "2.1");
  await editor.pick("Wiederholung", REPEATS.U);
  await editor.pick("Tag", "Fr");
  await editor.field("Beginn").fill("12:00");
  await editor.field("Ende").fill("13:30");
  await editor.write("Raum", "KA.200");
  await editor.press("Hinzufügen");
  await editor.expectClosed();

  await app.backToGrid();
  await app.showDay("Fr");
  await expect(app.block("LAB Pr · 2.1 KA.200")).toBeVisible();
  await editor.edit(app.block("LAB"));
  await editor.write("Raum", "KA.300");
  await editor.press("Speichern");
  await editor.expectClosed();
  await expect(app.block("LAB Pr · 2.1 KA.300")).toBeVisible();

  await editor.edit(app.block("LAB"));
  await editor.press("Termin löschen");
  await editor.expectClosed();
  await expect(app.block("LAB")).toHaveCount(0);
  await app.press(app.button("Rückgängig", app.toasts));
  await expect(app.block("LAB Pr · 2.1 KA.300")).toBeVisible();
});

test("a refused press goes to the first thing that is missing, in sight", async ({
  app,
  editor,
}) => {
  await app.open({
    profiles: [profile("Plan A", [timetable("Eigene", [])])],
  });
  await editor.add();
  const goesTo = async (name: string) => {
    await editor.press("Hinzufügen");
    const field = editor.field(name).or(editor.button(name)).first();
    await expect(field).toBeFocused();
    await expect(field).toBeInViewport({ ratio: 1 });
    expect(await isInSight(field)).toBe(true);
  };
  await editor.press("Vorlesung");
  await editor.write("Notiz", "a',b");
  await goesTo("Fach");
  await editor.write("Fach", "X");
  await goesTo("Vorlesung");
  await editor.press("Vorlesung");
  await editor.write("Gruppe", "3");
  await goesTo("Gruppe");
  await editor.write("Gruppe", "3.1");
  await goesTo("Beginn");
  await editor.press("08:00-09:30");
  await goesTo("Notiz");
  await editor.field("Notiz").fill("");
  await editor.pick("Wiederholung", REPEATS.I);
  await goesTo("Termin hinzufügen");
  await editor.press("Termin hinzufügen");
  await editor.press("Hinzufügen");
  await editor.expectClosed();
});

test("a suggestion is taken by a press", async ({ app, editor }) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  await editor.field("Raum").scrollIntoViewIfNeeded();
  await app.press(editor.field("Raum"));
  await expect(editor.suggestions.first()).toBeVisible();
  await editor.field("Raum").fill("we");
  await expect(editor.suggestions).toHaveText(["WE.002", "WE.001"]);
  const field = (await editor.field("Raum").boundingBox())!;
  const list = (await app.page.getByRole("listbox").boundingBox())!;
  expect(list.x).toBeGreaterThanOrEqual(field.x - 1);
  expect(list.width).toBeLessThanOrEqual(field.width + 1);
  await app.press(editor.suggestions.last());
  await expect(editor.suggestions).toHaveCount(0);
  await expect(editor.field("Raum")).toHaveValue("WE.001");
  await expect(editor.form).toBeVisible();
});

test("suggestions hide nothing of the form from screen readers", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  await editor.field("Fach").fill("Q");
  await expect(editor.save).toBeVisible();
  await editor.field("Fach").fill("M");
  await expect(editor.suggestions.first()).toBeVisible();
  test.fail(
    !!process.env.OLD,
    "an open list hides everything else, also the button that saves",
  );
  await expect(editor.save).toBeVisible();
});

test("removing dates leaves the focus among the dates", async ({
  app,
  editor,
}) => {
  await app.open({
    profiles: [
      profile("Plan A", [
        timetable("Eigene", [
          subject("SEM", {
            repeat: dated(["2026-10-21", "2026-10-28", "2026-11-04"]),
          }),
        ]),
      ]),
    ],
  });
  await app.showDay("Mi");
  await editor.edit(app.block("SEM"));
  const remove = editor.button("Termin entfernen");
  const press = async (i: number) => {
    await remove.nth(i).focus();
    await remove.nth(i).press("Enter");
  };
  await press(0);
  await expect(remove).toHaveCount(2);
  await expect(editor.field("Datum", editor.dates.first())).toHaveValue(
    "2026-10-28",
  );
  await expect(remove.first()).toBeFocused();
  test.fail(!!process.env.OLD, "the focus is lost with the last date");
  await press(1);
  await expect(remove).toHaveCount(1);
  await expect(remove).toBeFocused();
  await press(0);
  await expect(editor.button("Termin hinzufügen")).toBeFocused();
});

test.describe("a form that has come in", () => {
  test.use(WITHOUT_MOTION);

  test("only the fields scroll, title and buttons stay", async ({
    app,
    editor,
  }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable("Eigene", [
            subject("SEM", {
              repeat: dated(["2026-10-21", "2026-10-28", "2026-11-04"]),
            }),
          ]),
        ]),
      ],
    });
    await app.showDay("Mi");
    await editor.edit(app.block("SEM"));
    const title = editor.form.getByRole("heading", {
      name: "Termin bearbeiten",
    });
    const places = async () => [
      (await title.boundingBox())!.y,
      (await editor.save.boundingBox())!.y,
    ];
    const before = await places();
    const box = editor.form.getByRole("checkbox");
    await box.scrollIntoViewIfNeeded();
    await expect(box).toBeInViewport({ ratio: 1 });
    expect(await isInSight(box)).toBe(true);
    expect(await places()).toEqual(before);
    await expect(title).toBeInViewport();
    await expect(editor.save).toBeInViewport({ ratio: 1 });
    expect(await app.page.evaluate(() => window.scrollY)).toBe(0);
  });
});

test("the calendar opens in the form, in its place", async ({
  app,
  editor,
}) => {
  await app.open({
    profiles: [profile("Plan A", [timetable("Eigene", [])])],
  });
  await editor.add();
  await editor.write("Fach", "X");
  await editor.press("08:00-09:30");
  await editor.pick("Wiederholung", REPEATS.I);
  await editor.press("Im Kalender wählen");
  const calendar = editor.form.getByRole("grid", { name: "Oktober 2026" });
  for (const day of ["22", "24"])
    await app.press(
      calendar.getByRole("gridcell", {
        name: new RegExp(`\\b${day}\\. Oktober`),
      }),
    );
  await expect(editor.dates).toHaveCount(2);
  await editor.press("Hinzufügen");
  await editor.expectClosed();
  await expect
    .poll(async () => (await storedClasses(app))[0]?.repeat)
    .toEqual(dated(["2026-10-22", "2026-10-24"]));
});

test("closed, the form gives the focus back to where it was opened", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.showDay("Mi");
  const block = app.block("PHY SU");
  await editor.edit(block);
  await editor.press("Abbrechen");
  await editor.expectClosed();
  await expect(block).toBeFocused();
  await editor.edit(block);
  await editor.write("Raum", "WE.9");
  await editor.press("Speichern");
  await editor.expectClosed();
  await expect(block).toBeFocused();
  await editor.copy(block);
  await app.press(app.button("Abbrechen"));
  await expect(app.dialog).toHaveCount(0);
  await expect(block).toBeFocused();
});

test("a class that goes to another day takes the focus along, a deleted one leaves it to the grid", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.showDay("Mi");
  await editor.edit(app.block("PHY SU"));
  await editor.pick("Tag", "Do");
  await editor.press("Speichern");
  await editor.expectClosed();
  await expect(app.block("PHY SU")).toBeFocused();
  await editor.edit(app.block("PHY SU"));
  await editor.press("Termin löschen");
  await editor.expectClosed();
  await expect(app.block("PHY SU")).toHaveCount(0);
  await expect.poll(() => hasFocusIn(app.grid)).toBe(true);
});

test.describe("closed, the dialog of an update gives the focus back", () => {
  const OLD = timetable("BEI3", BEI3.subjects.subjects.slice(1), {
    origin: FROM_CATALOG,
  });
  test.use({ catalog: CATALOG });

  const offer = (app: App) =>
    app.button("Aktualisierung für BEI3 verfügbar", panel(app));
  const update = (app: App) =>
    app.page.getByRole("dialog", { name: "Update für BEI3" });
  const pencil = (app: App) =>
    app.button("BEI3 umbenennen oder entfernen", panel(app));
  const openUpdate = async (app: App) => {
    await app.press(offer(app));
    await expect(app.button("Übernehmen", update(app))).toBeEnabled();
  };
  test.beforeEach(async ({ app }) => {
    await app.open({ profiles: [profile("Plan A", [OLD])] });
    await app.openPanel("Gruppen");
    await openUpdate(app);
  });

  test("put off, to its button", async ({ app }) => {
    await app.press(app.button("Später"));
    await expect(update(app)).toHaveCount(0);
    await expect(offer(app)).toBeFocused();
  });

  for (const answer of ["Übernehmen", "Ablehnen"])
    test(`${answer}: the button goes, so to the pencil`, async ({ app }) => {
      await app.press(app.button(answer));
      await expect(update(app)).toHaveCount(0);
      await expect(offer(app)).toHaveCount(0);
      await expect(pencil(app)).toBeFocused();
    });

  test("taken over in another tab, to the pencil, too", async ({
    app,
    context,
  }) => {
    const other = app.inTab(await context.newPage());
    await other.page.goto("/");
    await other.openPanel("Gruppen");
    await openUpdate(other);
    await other.press(other.button("Übernehmen"));
    await expect(update(app)).toHaveCount(0);
    await app.page.bringToFront();
    await expect(pencil(app)).toBeFocused();
  });
});

test.describe("questions about a catalog timetable", () => {
  const CATALOGS = timetable("BEI3", BEI3.subjects.subjects, {
    origin: FROM_CATALOG,
  });
  test.use({ catalog: CATALOG });

  test("lead on into the form, or back", async ({ app, editor }) => {
    await app.open({ profiles: [profile("Plan A", [CATALOGS])] });
    await app.showDay("Mi");
    const block = app.block("PHY SU");
    await editor.openEdit(block);
    await editor.answer("BEI3 bearbeiten?", "Abbrechen");
    await expect(block).toBeFocused();
    await editor.openEdit(block);
    await editor.answer("BEI3 bearbeiten?", "Bearbeiten");
    await expect(editor.form).toBeVisible();
    await editor.press("Abbrechen");
    await editor.expectClosed();
    await expect(block).toBeFocused();
  });

  test("copy into it, in front of the choice", async ({ app, editor }) => {
    await app.open({ profiles: [profile("Plan A", [CATALOGS])] });
    await app.showDay("Mi");
    await editor.copy(app.block("PHY SU"));
    await app.press(app.page.getByRole("button", { name: /^BEI3 / }));
    await editor.answer("Termin in BEI3 kopieren?", "Kopieren");
    await expect(app.dialog).toHaveCount(0);
    await app.press(app.button("Bearbeiten", app.toasts));
    await expect(editor.form).toBeVisible();
    await editor.write("Raum", "WE.77");
    await editor.press("Speichern");
    await editor.expectClosed();
    await expect
      .poll(async () => (await storedClasses(app)).length)
      .toBe(BEI3.subjects.subjects.length + 1);
  });
});

test("long names without spaces break instead of running out", async ({
  app,
  editor,
}) => {
  await app.open({
    profiles: [
      profile("Plan A", [
        timetable(
          LONG,
          [
            subject(LONG, {
              repeat: weekly("wednesday", "A", "08:00–09:30", LONG, LONG),
            }),
          ],
          { origin: { kind: "catalog", path: "x.timetable" } },
        ),
      ]),
    ],
  });
  await app.showDay("Mi");
  await editor.openEdit(app.block(LONG));
  await expect(editor.asks(`${LONG} bearbeiten?`)).toBeVisible();
  expect(await widerThanItself(editor)).toBe(0);
  await editor.answer(`${LONG} bearbeiten?`, "Bearbeiten");
  await expect(editor.form).toBeVisible();
  expect(await widerThanItself(editor)).toBe(0);
  await editor.press("Abbrechen");
  await editor.expectClosed();

  await editor.copy(app.block(LONG));
  expect(await widerThanItself(editor)).toBe(0);
  await app.press(app.button("Abbrechen"));
  await expect(app.dialog).toHaveCount(0);

  await editor.openAdd();
  const question = editor.asks(`Fach zu ${LONG} hinzufügen?`);
  await expect(question).toBeVisible();
  expect(await widerThanItself(editor)).toBe(0);
});

test("a dialog opened from the details keeps the keys", async ({
  app,
  editor,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.showDay("Mi");
  for (const action of ["Termin bearbeiten", "Termin kopieren"]) {
    await editor.inDetails(app.block("PHY SU"), action);
    const dialog = page.getByRole("dialog", { name: action });
    await expect(dialog).toBeVisible();
    await expect(details(app)).toHaveCount(0);
    expect(await hasFocusIn(dialog)).toBe(true);
    for (const _ of "123") await page.keyboard.press("Tab");
    expect(await hasFocusIn(dialog)).toBe(true);
    await app.press(app.button("Abbrechen", dialog));
    await expect(dialog).toHaveCount(0);
  }
});

test("the details of a class switched off keep what they say as they close", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.press(app.block("PHY SU"));
  await expect(details(app)).toBeVisible();
  const said = await details(app).evaluateHandle((one) => {
    const said = new Set<string>();
    const look = () => {
      if (!one.isConnected) return;
      said.add(one.querySelector("h3")?.textContent ?? "");
      requestAnimationFrame(look);
    };
    look();
    return said;
  });
  await app.press(app.button("Termin ausschalten"));
  await expect(details(app)).toHaveCount(0);
  expect(await said.evaluate((all) => [...all])).toEqual(["PHY"]);
  await expect(app.block("PHY SU")).toHaveCount(0);
  await expect.poll(() => hasFocusIn(app.grid)).toBe(true);
});

test.describe("an update of long names", () => {
  test.use({
    catalog: {
      "timetables/EI/BEI3.timetable": [
        subject(LONG, { group: "2.1" }),
        subject(`${LONG}X`, {
          repeat: weekly("monday", "A", "08:00–09:30", LONG, LONG),
        }),
      ],
    },
  });

  test("breaks them instead of running out", async ({ app, editor }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable("BEI3", [subject(`${LONG}X`, {}), subject("OLD", {})], {
            origin: FROM_CATALOG,
          }),
        ]),
      ],
    });
    await app.openPanel("Gruppen");
    await app.press(app.button("Aktualisierung für BEI3 verfügbar"));
    const update = app.page.getByRole("dialog", { name: "Update für BEI3" });
    await expect(update.getByRole("list")).toHaveCount(3);
    expect(await widerThanItself(editor)).toBe(0);
    const right = await update.evaluate((one) => {
      const range = document.createRange();
      range.selectNodeContents(one);
      return Math.max(...[...range.getClientRects()].map((box) => box.right));
    });
    const box = (await update.boundingBox())!;
    expect(right).toBeLessThanOrEqual(box.x + box.width + 1);
  });
});
