import { expect, test as base } from "./app";
import {
  Editor,
  FROM_CATALOG,
  storedClasses,
  storedTimetables,
} from "./classes";
import { CATALOG, profile, subject, timetable, weekly } from "./data";

const test = base.extend<{ editor: Editor }>({
  editor: async ({ app }, provide) => provide(new Editor(app)),
});
test.use({ catalog: CATALOG });

const on = (name: string, day = "wednesday", room = "KA.1") =>
  subject(name, { repeat: weekly(day, "A", "08:00–09:30", room) });
const OWN = timetable("Eigene", [on("MA3"), on("PHY", "thursday")]);
const CATALOGS = timetable("BEI3", [on("MA3"), on("PHY", "thursday")], {
  origin: FROM_CATALOG,
  rejected: ["12345678"],
  off: [1],
});
const EDIT = "BEI3 bearbeiten?";
const ADD = "Fach zu BEI3 hinzufügen?";
const COPY = "Termin in BEI3 kopieren?";

const names = async (app: Editor["app"], index = 0) =>
  (await storedClasses(app, index)).map(({ name }) => name);

test.describe("a timetable from the catalog", () => {
  test("is asked about before its class is edited, and stays the catalog's until something is saved", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: [profile("Plan A", [CATALOGS])] });
    await editor.openEdit(app.block("MA3"));
    const question = editor.asks(EDIT);
    await expect(question).toContainText(
      "„BEI3“ kommt aus dem Katalog. Nach einer Änderung ist es dein eigener Stundenplan und bekommt keine Katalog-Updates mehr. Die Änderung gilt nur in „Plan A“.",
    );
    await expect(editor.form).toHaveCount(0);
    await editor.answer(EDIT, "Abbrechen");
    await editor.expectClosed();

    await editor.openEdit(app.block("MA3"));
    await editor.answer(EDIT, "Bearbeiten");
    await expect(
      editor.form.getByText(
        "„BEI3“ stammt aus dem Katalog. Sobald du eine Änderung speicherst, bekommt er keine Katalog-Updates mehr.",
      ),
    ).toBeVisible();
    await editor.press("Abbrechen");
    await editor.expectClosed();
    expect(await storedTimetables(app)).toEqual([CATALOGS]);

    await editor.openEdit(app.block("MA3"));
    await editor.answer(EDIT, "Bearbeiten");
    await editor.write("Raum", "KA.2");
    await editor.press("Speichern");
    await editor.expectClosed();
    await expect
      .poll(async () => (await storedTimetables(app))[0])
      .toMatchObject({
        name: "BEI3",
        origin: { kind: "local" },
        rejected: [],
        subjects: { extra: [{ enabled: true }, { enabled: false }] },
      });

    await editor.openEdit(app.block("MA3"));
    await expect(editor.form).toBeVisible();
    await expect(editor.form.getByText("stammt aus dem Katalog")).toHaveCount(
      0,
    );
  });

  test("offers an empty timetable for a class of one's own", async ({
    app,
    editor,
  }) => {
    await app.open({
      profiles: [
        profile("Plan A", [CATALOGS, timetable("neuer stundenplan", [])]),
      ],
    });
    await editor.openAdd();
    await expect(editor.asks(ADD)).toContainText(
      "„BEI3“ kommt aus dem Katalog und bekäme danach keine Updates mehr. Lege eigene Fächer besser in einem leeren Stundenplan an.",
    );
    await editor.answer(ADD, "Leeren Stundenplan anlegen");
    await expect(
      editor.form.getByText("Änderungen gelten nur für „Neuer Stundenplan 2“"),
    ).toBeVisible();
    await editor.write("Fach", "X");
    await editor.press("08:00-09:30");
    await editor.press("Hinzufügen");
    await editor.expectClosed();
    await expect.poll(() => names(app, 2)).toEqual(["X"]);
    const [first, , fresh] = await storedTimetables(app);
    expect(first).toEqual(CATALOGS);
    expect(fresh).toMatchObject({
      name: "Neuer Stundenplan 2",
      origin: { kind: "local" },
    });
  });

  test("takes a class of one's own all the same", async ({ app, editor }) => {
    await app.open({ profiles: [profile("Plan A", [CATALOGS])] });
    await editor.openAdd();
    await editor.answer(ADD, "Abbrechen");
    await editor.expectClosed();
    await editor.openAdd();
    await editor.answer(ADD, "Trotzdem zu BEI3 hinzufügen");
    await editor.write("Fach", "X");
    await editor.press("08:00-09:30");
    await editor.press("Hinzufügen");
    await editor.expectClosed();
    await expect.poll(() => names(app)).toEqual(["MA3", "PHY", "X"]);
    expect((await storedTimetables(app))[0].origin).toEqual({ kind: "local" });
  });
});

test.describe("a copied class", () => {
  const dialog = (editor: Editor) =>
    editor.app.page.getByRole("dialog", { name: "Termin kopieren" });
  const openCopy = (editor: Editor) =>
    editor.copy(editor.app.block("MA3").first());

  test("goes into any timetable, its own, too, or a new one", async ({
    app,
    editor,
  }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable("Zusatz 10", []),
          CATALOGS,
          OWN,
          timetable("Zusatz 9", []),
        ]),
      ],
    });
    await openCopy(editor);
    await expect(
      dialog(editor).getByText(
        "In welchen Stundenplan soll „MA3 SU“ kopiert werden?",
      ),
    ).toBeVisible();
    await expect(
      dialog(editor)
        .getByRole("button")
        .filter({ hasText: /Stundenplan|Katalog/ }),
    ).toHaveText([
      "BEI3Aus dem Katalog",
      "EigeneEigener Stundenplan",
      "Zusatz 9Eigener Stundenplan",
      "Zusatz 10Eigener Stundenplan",
      "In einen neuen Stundenplan",
    ]);
    await dialog(editor)
      .getByRole("button", { name: /^Eigene/ })
      .click();
    await expect(dialog(editor)).toHaveCount(0);
    await expect(
      app.toasts.getByText("Termin in „Eigene“ kopiert."),
    ).toBeVisible();
    await expect.poll(() => names(app, 2)).toEqual(["MA3", "PHY", "MA3"]);

    await openCopy(editor);
    await app.button("In einen neuen Stundenplan").click();
    await expect(
      app.toasts.getByText("Termin in „Neuer Stundenplan“ kopiert."),
    ).toBeVisible();
    await expect.poll(() => names(app, 4)).toEqual(["MA3"]);
  });

  test("is copied switched on, and once however often it is pressed", async ({
    app,
    editor,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [timetable("Leer", []), OWN])],
    });
    await openCopy(editor);
    await dialog(editor).getByRole("button", { name: /^Leer/ }).dblclick();
    await expect(dialog(editor)).toHaveCount(0);
    await expect.poll(() => names(app)).toEqual(["MA3"]);
    const [stored] = await storedTimetables(app);
    expect(stored.subjects.extra).toEqual([{ enabled: true }]);
  });

  test("ends the updates of a catalog timetable only after a question", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: [profile("Plan A", [CATALOGS, OWN])] });
    await openCopy(editor);
    const choice = dialog(editor).getByRole("button", { name: /^BEI3/ });
    await choice.click();
    await expect(editor.asks(COPY)).toContainText(
      "Nach einer Änderung ist es dein eigener Stundenplan",
    );
    await editor.answer(COPY, "Abbrechen");
    await expect(dialog(editor)).toBeVisible();
    expect(await storedTimetables(app)).toEqual([CATALOGS, OWN]);
    await choice.click();
    await editor.answer(COPY, "Kopieren");
    await expect(dialog(editor)).toHaveCount(0);
    await expect.poll(() => names(app)).toEqual(["MA3", "PHY", "MA3"]);
    expect((await storedTimetables(app))[0].origin).toEqual({ kind: "local" });
  });

  test("is edited from its toast, the copy and not the class itself", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: [profile("Plan A", [OWN])] });
    await openCopy(editor);
    await dialog(editor)
      .getByRole("button", { name: /^Eigene/ })
      .click();
    await app.button("Bearbeiten", app.toasts).click();
    await expect(editor.form).toBeVisible();
    await editor.write("Raum", "KA.9");
    await editor.press("Speichern");
    await editor.expectClosed();
    await expect
      .poll(async () =>
        (await storedClasses(app)).map(({ name, repeat }) =>
          "location" in repeat ? `${name} ${repeat.location}` : name,
        ),
      )
      .toEqual(["MA3 KA.1", "PHY KA.1", "MA3 KA.9"]);
  });

  test("that is gone by now is not edited from its toast", async ({
    app,
    editor,
    context,
  }) => {
    await app.open({ profiles: [profile("Plan A", [OWN])] });
    await openCopy(editor);
    await dialog(editor)
      .getByRole("button", { name: /^Eigene/ })
      .click();
    await expect.poll(async () => (await names(app)).length).toBe(3);
    const other = await context.newPage();
    await other.goto("/");
    await other.evaluate(
      (profiles) => localStorage.setItem("tt.profiles.v1", profiles),
      JSON.stringify([profile("Plan A", [OWN])]),
    );
    await expect(app.block("MA3")).toHaveCount(1);
    await app.button("Bearbeiten", app.toasts).click();
    await expect(
      app.toasts.getByText("Termin in „Eigene“ kopiert."),
    ).toHaveCount(0);
    await editor.expectClosed();
  });
});

test.describe("a deleted class", () => {
  const removed = "Termin aus „BEI3“ gelöscht.";

  test("comes back by Undo, its timetable the catalog's again", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: [profile("Plan A", [CATALOGS])] });
    await editor.openEdit(app.block("MA3"));
    await editor.answer(EDIT, "Bearbeiten");
    await editor.press("Termin löschen");
    await editor.expectClosed();
    await expect(app.toasts.getByText(removed)).toBeVisible();
    await expect(app.block("MA3")).toHaveCount(0);
    await expect
      .poll(async () => (await storedTimetables(app))[0])
      .toEqual(timetable("BEI3", [on("PHY", "thursday")], { off: [0] }));
    await app.button("Rückgängig", app.toasts).click();
    await expect(app.block("MA3")).toBeVisible();
    await expect.poll(() => storedTimetables(app)).toEqual([CATALOGS]);
  });

  test("does not come back over a later change, and the app says so", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: [profile("Plan A", [OWN])] });
    await editor.edit(app.block("MA3"));
    await editor.press("Termin löschen");
    await editor.expectClosed();
    await editor.edit(app.block("PHY"));
    await editor.write("Raum", "KA.5");
    await editor.press("Speichern");
    await editor.expectClosed();
    await app.button("Rückgängig", app.toasts).click();
    await expect(
      app.toasts.getByText(
        "Lässt sich nicht mehr rückgängig machen: Inzwischen wurde etwas geändert.",
      ),
    ).toBeVisible();
    await expect.poll(() => names(app)).toEqual(["PHY"]);
  });
});

test("a locked profile offers no way to write a class", async ({ app }) => {
  await app.open({ profiles: [profile("Plan A", [OWN], true)] });
  await app.openPanel("Gruppen");
  await expect(app.button("Fach hinzufügen")).toHaveCount(0);
  await app.block("MA3").click();
  await expect(app.button("In der Gruppenwahl zeigen")).toBeVisible();
  await expect(app.button("Termin bearbeiten")).toHaveCount(0);
  await expect(app.button("Termin kopieren")).toHaveCount(0);
});

test.describe("a form whose code does not come", () => {
  test.use({ expectedErrors: /Failed to load resource/ });

  test("opens neither then nor later by itself, but with the next press", async ({
    app,
    editor,
    context,
  }) => {
    await app.open({ profiles: [profile("Plan A", [OWN])] });
    await app.openPanel("Gruppen");
    // Another part that comes just now would be missed, too.
    await app.page.waitForLoadState("networkidle");
    const code = "**/assets/*.js";
    await context.route(code, (route) => route.abort());
    await editor.openAdd();
    await expect(app.toasts.getByText(/^Ein Teil der App/)).toBeVisible();
    await expect(app.dialog).toHaveCount(0);

    const comes = app.page.waitForResponse(code);
    await context.unroute(code);
    await (await comes).finished();
    // An open form would keep the press from the grid.
    await editor.edit(app.block("MA3 SU"));
    await expect(editor.form).toHaveAccessibleName("Termin bearbeiten");
  });
});

test("a form called off with Escape before its code is there does not open over what is written since", async ({
  app,
  editor,
  context,
}) => {
  await app.open({ profiles: [profile("Plan A", [OWN])] });
  await app.openPanel("Notizen");
  await app.page.waitForLoadState("networkidle");
  const code = "**/assets/lesson-dialogs*.js";
  const { promise: comes, resolve: letGo } = Promise.withResolvers<void>();
  await context.route(code, async (route) => {
    await comes;
    await route.continue();
  });
  const asked = app.page.waitForRequest(code);
  await editor.openEdit(app.block("PHY"));
  await asked;
  await app.page.keyboard.press("Escape");
  await app.notes.click();
  await app.page.keyboard.type("Hallo ");
  const isThere = app.page.waitForResponse(code);
  letGo();
  await (await isThere).finished();
  const opens = editor.form.waitFor({ timeout: 1000 });
  expect(
    await opens.then(
      () => "the form opens",
      () => "nothing opens",
    ),
  ).toBe("nothing opens");
  await app.page.keyboard.type("Welt");
  await expect(app.notes).toHaveValue("Hallo Welt");
});

test.describe("another tab", () => {
  const LOCKED = profile("Plan A", [OWN], true);
  const RENAMED = profile("Plan A", [{ ...OWN, name: "Meine" }]);
  const SHIFTED = profile("Plan A", [
    timetable("Eigene", OWN.subjects.subjects.slice(1)),
  ]);
  const CHANGED = profile("Plan A", [
    timetable("Eigene", [
      on("MA3", "wednesday", "KA.7"),
      on("PHY", "thursday"),
    ]),
  ]);
  const OTHERS = profile("Plan A", [
    timetable("Eigene", [on("MA3"), on("CHE", "friday")]),
  ]);

  for (const [name, changed, stays] of [
    ["locks the profile", LOCKED, false],
    ["renames the timetable", RENAMED, false],
    ["removes the class", SHIFTED, false],
    ["changes the class", CHANGED, false],
    ["changes another class", OTHERS, true],
  ] as const)
    test(`${name}: the form ${stays ? "stays" : "closes, for good"}`, async ({
      app,
      editor,
      context,
    }) => {
      await app.open({ profiles: [profile("Plan A", [OWN])] });
      await editor.edit(app.block("MA3"));
      await editor.write("Raum", "KA.99");
      const other = await context.newPage();
      await other.goto("/");
      const write = (one: typeof LOCKED) =>
        other.evaluate(
          (profiles) => localStorage.setItem("tt.profiles.v1", profiles),
          JSON.stringify([one]),
        );
      await write(changed);
      if (stays) {
        await expect(app.page.getByText("CHE").first()).toBeAttached();
        await editor.press("Speichern");
        await editor.expectClosed();
        await expect
          .poll(async () =>
            (await storedClasses(app)).map(
              ({ repeat }) => "day" in repeat && repeat.day,
            ),
          )
          .toEqual(["wednesday", "friday"]);
        return;
      }
      await editor.expectClosed();
      await write(profile("Plan A", [OWN]));
      // A class that is still to change would close what the press opens.
      await expect(app.page.getByText("KA.7")).toHaveCount(0);
      await expect(app.block("MA3")).toBeVisible();
      await app.block("MA3").click();
      await expect(app.button("Termin bearbeiten")).toBeVisible();
      await editor.expectClosed();
    });

  for (const [name, action, title] of [
    ["the choice for a copy", "Termin kopieren", "Termin kopieren"],
    ["the question before the form", "Termin bearbeiten", EDIT],
  ] as const)
    test(`locks the profile: ${name} closes, for good`, async ({
      app,
      editor,
      context,
    }) => {
      const open = profile("Plan A", [CATALOGS]);
      await app.open({ profiles: [open] });
      await editor.inDetails(app.block("MA3"), action);
      await expect(editor.asks(title)).toBeVisible();
      const other = await context.newPage();
      await other.goto("/");
      const write = (one: typeof open) =>
        other.evaluate(
          (profiles) => localStorage.setItem("tt.profiles.v1", profiles),
          JSON.stringify([one]),
        );
      await write({ ...open, locked: true });
      await expect(editor.asks(title)).toHaveCount(0);
      await write(open);
      await app.block("MA3").click();
      await expect(app.button("Termin bearbeiten")).toBeVisible();
      await expect(editor.asks(title)).toHaveCount(0);
    });
});
