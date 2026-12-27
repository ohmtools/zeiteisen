import { expect, test as base } from "./app";
import { Editor, PROBLEMS, REPEATS, storedClasses } from "./classes";
import {
  BEI3,
  CATALOG,
  dated,
  DEGREE,
  profile,
  slot,
  subject,
  timetable,
  weekly,
} from "./data";

const test = base.extend<{ editor: Editor }>({
  editor: async ({ app }, provide) => provide(new Editor(app)),
});

const EMPTY = [profile("Plan A", [timetable("Eigene", [])])];

test("an empty form is a weekly lecture on Monday", async ({ app, editor }) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  await expect(
    editor.form.getByText(
      "Änderungen gelten nur für „Eigene“ in diesem Profil.",
    ),
  ).toBeVisible();
  for (const name of ["Fach", "Gruppe", "Beginn", "Ende", "Raum", "Notiz"])
    await expect(editor.field(name)).toHaveValue("");
  await expect(editor.field("Gruppe")).toHaveAttribute(
    "placeholder",
    "z. B. 2.1, leer für keine Gruppe",
  );
  await editor.expectPicked("Studiengang", "Keiner");
  await editor.expectPicked("Wiederholung", "Wöchentlich");
  await editor.expectPicked("Tag", "Mo");
  const kinds = editor.form
    .getByRole("group", { name: "Art (mehrere möglich)" })
    .getByRole("button");
  await expect(kinds).toHaveText([
    "Vorlesung",
    "Praktikum",
    "Übung",
    "Tutorium",
    "Seminar",
    "Wahlfach",
  ]);
  await expect(editor.button("Vorlesung")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(kinds.and(app.page.locator("[aria-pressed=true]"))).toHaveCount(
    1,
  );
  await expect(
    editor.form.getByRole("checkbox", { name: /^Nur auf Anfrage/ }),
  ).not.toBeChecked();
  await expect(editor.button("Termin löschen")).toHaveCount(0);
});

test("every field arrives in the storage, without spaces around it", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  await editor.write("Fach", "  LAB 1 ");
  await editor.press("Vorlesung");
  await editor.press("Tutorium");
  await editor.press("Praktikum");
  await editor.write("Gruppe", " 4.2 ");
  await editor.pick("Wiederholung", REPEATS.U2);
  await editor.pick("Tag", "Do");
  await editor.field("Beginn").fill("07:05");
  await editor.field("Ende").fill("21:55");
  await editor.write("Raum", " KA.200 ");
  await editor.write("Lehrperson", " Prof. Größ ");
  await editor.field("Notiz").fill(" Laptop mitbringen ");
  await editor.form.getByRole("checkbox").check();
  await editor.press("Hinzufügen");
  await editor.expectClosed();
  await expect
    .poll(async () =>
      (await storedClasses(app)).slice(BEI3.subjects.subjects.length),
    )
    .toEqual([
      {
        repeat: weekly("thursday", "U2", "07:05–21:55", "KA.200", "Prof. Größ"),
        name: "LAB 1",
        kind: ["Pr", "Tu"],
        group: { category: 4, index: 2 },
        onDemand: true,
        note: "Laptop mitbringen",
      },
    ]);
  const [stored] = JSON.parse((await app.stored("tt.profiles.v1"))!);
  expect(stored.timetables[0].subjects.extra.at(-1)).toEqual({ enabled: true });
});

test("what is left empty is not stored", async ({ app, editor }) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  await editor.write("Fach", "X");
  await editor.field("Notiz").fill("  ");
  await editor.press("08:00-09:30");
  await editor.press("Hinzufügen");
  await editor.expectClosed();
  await expect
    .poll(() => storedClasses(app))
    .toEqual([
      {
        repeat: weekly("monday", "A", "08:00–09:30"),
        name: "X",
        kind: ["SU"],
        onDemand: false,
      },
    ]);
});

for (const [type, name] of Object.entries(REPEATS))
  test(`the repeat "${name}" is opened as what it is`, async ({
    app,
    editor,
  }) => {
    const one = subject("X", {
      repeat:
        type === "I"
          ? dated(["2026-10-21"])
          : weekly("wednesday", type, "08:00–09:30"),
    });
    await app.open({
      profiles: [profile("Plan A", [timetable("Eigene", [one])])],
    });
    await app.tab("Allgemein").click();
    await editor.edit(app.block("X"));
    await editor.expectPicked("Wiederholung", name);
    await expect(editor.field("Tag")).toHaveCount(type === "I" ? 0 : 1);
    await expect(editor.save).toBeDisabled();
    await editor.field("Wiederholung").click();
    await expect(editor.options("Wiederholung")).toHaveText(
      Object.values(REPEATS),
    );
  });

test("the days are Monday to Friday and the rest", async ({ app, editor }) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  await editor.field("Tag").click();
  await expect(editor.options("Tag")).toHaveText([
    "Mo",
    "Di",
    "Mi",
    "Do",
    "Fr",
    "Sonstige",
  ]);
});

const FULL = subject("MA3", {
  kind: ["Ue", "SU"],
  group: "2.1",
  degreeProgram: "B-XY",
  repeat: weekly("wednesday", "A", "09:45–11:15", "KA.101", "Prof. Gauß"),
  onDemand: true,
  note: "Laptop",
});

test("an edited class shows what it holds, and is saved only once something is different", async ({
  app,
  editor,
}) => {
  await app.open({
    profiles: [profile("Plan A", [timetable("Eigene", [FULL])])],
  });
  await editor.edit(app.block("MA3"));
  await expect(editor.field("Fach")).toHaveValue("MA3");
  await editor.expectPicked("Studiengang", "B-XY");
  await expect(editor.field("Gruppe")).toHaveValue("2.1");
  await editor.expectPicked("Tag", "Mi");
  await expect(editor.field("Beginn")).toHaveValue("09:45");
  await expect(editor.field("Ende")).toHaveValue("11:15");
  await expect(editor.field("Raum")).toHaveValue("KA.101");
  await expect(editor.field("Lehrperson")).toHaveValue("Prof. Gauß");
  await expect(editor.field("Notiz")).toHaveValue("Laptop");
  await expect(editor.form.getByRole("checkbox")).toBeChecked();

  await expect(editor.save).toHaveText("Speichern");
  await expect(editor.save).toBeDisabled();
  await editor.write("Raum", "KA.102");
  await expect(editor.save).toBeEnabled();
  await editor.write("Raum", "KA.101 ");
  await expect(editor.save, "a space at the end is no change").toBeDisabled();
  await editor.press("Übung");
  await editor.press("Übung");
  await expect(
    editor.save,
    "a kind keeps its place among the kinds",
  ).toBeDisabled();
  await editor.field("Notiz").fill("");
  await editor.press("Speichern");
  await editor.expectClosed();
  const { note: _, ...rest } = FULL;
  await expect.poll(() => storedClasses(app)).toEqual([rest]);
});

test("a class stored with spaces around its texts counts as unchanged", async ({
  app,
  editor,
}) => {
  await app.open({
    profiles: [
      profile("Plan A", [
        timetable("Eigene", [
          subject("MA3 ", {
            note: " Laptop ",
            repeat: weekly("wednesday", "A", "08:00–09:30"),
          }),
        ]),
      ]),
    ],
  });
  await editor.edit(app.block("MA3"));
  await expect(editor.save).toBeDisabled();
});

test("an edit leaves the class's place and its switch, and all others alone", async ({
  app,
  editor,
}) => {
  await app.open({
    profiles: [
      profile("Plan A", [
        timetable("Eigene", [subject("A1", {}), FULL, subject("Z1", {})], {
          off: [0],
        }),
      ]),
    ],
  });
  await editor.edit(app.block("MA3"));
  await editor.write("Fach", "MA4");
  await editor.press("Speichern");
  await editor.expectClosed();
  await expect
    .poll(async () => (await storedClasses(app)).map(({ name }) => name))
    .toEqual(["A1", "MA4", "Z1"]);
  const [stored] = JSON.parse((await app.stored("tt.profiles.v1"))!);
  expect(stored.timetables[0].subjects.extra).toEqual([
    { enabled: false },
    { enabled: true },
    { enabled: true },
  ]);
});

test("cancelled, nothing is stored and the next form starts afresh", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  await editor.press("Hinzufügen");
  await editor.write("Fach", "X");
  await editor.press("Abbrechen");
  await editor.expectClosed();
  await editor.add();
  await expect(editor.field("Fach")).toHaveValue("");
  await expect(editor.form.getByText(PROBLEMS.time)).toHaveCount(0);
  expect(await storedClasses(app)).toEqual([]);
});

test("what is missing is said at its field, once saving was tried, and goes as it is put in", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  await editor.press("Vorlesung");
  await editor.write("Gruppe", "2.3");
  const texts = [PROBLEMS.name, PROBLEMS.kinds, PROBLEMS.group, PROBLEMS.time];
  for (const text of texts)
    await expect(editor.form.getByText(text)).toHaveCount(0);

  await editor.press("Hinzufügen");
  await editor.expectProblem(editor.field("Fach"), PROBLEMS.name);
  await editor.expectProblem(editor.button("Vorlesung"), PROBLEMS.kinds);
  await editor.expectProblem(editor.field("Gruppe"), PROBLEMS.group);
  await editor.expectProblem(editor.field("Beginn"), PROBLEMS.time);
  await editor.expectProblem(editor.field("Ende"), PROBLEMS.time);
  for (const name of ["Fach", "Gruppe", "Beginn", "Ende"])
    await expect(editor.field(name)).toHaveAttribute("aria-invalid", "true");

  await editor.write("Fach", "X");
  await expect(editor.form.getByText(PROBLEMS.name)).toHaveCount(0);
  await expect(editor.field("Fach")).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await editor.press("Seminar");
  await expect(editor.form.getByText(PROBLEMS.kinds)).toHaveCount(0);
  await editor.write("Gruppe", "2.2");
  await expect(editor.form.getByText(PROBLEMS.group)).toHaveCount(0);
  await editor.field("Beginn").fill("10:00");
  await editor.field("Ende").fill("10:00");
  await expect(editor.form.getByText(PROBLEMS.time)).toBeVisible();
  await editor.field("Ende").fill("10:01");
  await expect(editor.form.getByText(PROBLEMS.time)).toHaveCount(0);
  await editor.press("Hinzufügen");
  await editor.expectClosed();
});

test("a group whose index is above its category is refused with a word about the index", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  await editor.press("Hinzufügen");
  const group = editor.field("Gruppe");
  await editor.write("Gruppe", "2.3");
  await expect(group).toHaveAccessibleDescription(/\S/);
  await expect(group).toHaveAccessibleDescription(
    /(Index|zweite Zahl)[^,;]*(höchstens|größer|über|bis)/,
  );
});

test("a group is written as category.index, up to 99", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  await editor.press("Hinzufügen");
  const problem = editor.form.getByText(PROBLEMS.group);
  for (const [text, isGroup] of [
    ["2", false],
    ["2.1", true],
    ["2,1", false],
    ["1.1", true],
    ["2.0", false],
    ["99.99", true],
    ["100.1", false],
    [" ", true],
    ["0.0", false],
    ["-1.1", false],
    ["02.01", true],
    ["2.1.1", false],
  ] as const) {
    await editor.write("Gruppe", text);
    await expect(problem, `"${text}"`).toHaveCount(isGroup ? 0 : 1);
  }
});

test("an apostrophe right before , ] or } is refused in every text", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  await editor.write("Fach", "X");
  await editor.press("08:00-09:30");
  const names = ["Fach", "Raum", "Lehrperson", "Notiz"];
  for (const name of names) await editor.write(name, "a',b");
  await editor.press("Hinzufügen");
  await expect(editor.form.getByText(PROBLEMS.quote)).toHaveCount(4);
  for (const name of names) {
    await expect(editor.field(name)).toHaveAccessibleDescription(
      PROBLEMS.quote,
    );
    await editor.write(name, "O'Neill, 'x' ");
  }
  await expect(editor.form.getByText(PROBLEMS.quote)).toHaveCount(0);
  await editor.press("Hinzufügen");
  await editor.expectClosed();
});

test("a refused degree program gets the focus, like every field that is refused", async ({
  app,
  editor,
}) => {
  const name = "Bachelor 'dual', 2026";
  await app.open({
    profiles: EMPTY,
    raw: { "tt.degrees.v1": JSON.stringify([{ name, data: DEGREE }]) },
  });
  await editor.add();
  await editor.write("Fach", "X");
  await editor.press("08:00-09:30");
  await editor.pick("Studiengang", name);
  await editor.press("Hinzufügen");
  await expect(editor.form.getByText(PROBLEMS.quote)).toBeVisible();
  await expect(editor.field("Studiengang")).toBeFocused();
  await expect(editor.field("Studiengang")).toHaveAccessibleDescription(
    PROBLEMS.quote,
  );
});

test("the very same class is not taken twice, but an unchanged copy may stay", async ({
  app,
  editor,
}) => {
  const twin = subject("MA3", {
    repeat: weekly("wednesday", "A", "08:00–09:30"),
  });
  const other = subject("PHY", {
    repeat: weekly("wednesday", "A", "08:00–09:30"),
  });
  await app.open({
    profiles: [profile("Plan A", [timetable("Eigene", [twin, twin, other])])],
  });
  await editor.edit(app.block("PHY"));
  const alert = editor.form.getByRole("alert");
  await editor.write("Fach", "MA3");
  await expect(alert).toHaveText(PROBLEMS.duplicate);
  await expect(editor.save).toBeDisabled();
  await editor.field("Fach").press("Enter");
  await expect(editor.form).toBeVisible();
  await editor.write("Raum", "KA.1");
  await expect(alert).toHaveCount(0);
  await expect(editor.save).toBeEnabled();
  await editor.press("Abbrechen");
  await editor.expectClosed();

  await editor.edit(app.block("MA3").first());
  await expect(alert).toHaveCount(0);
  await editor.write("Raum", "KA.1");
  await editor.press("Speichern");
  await editor.expectClosed();
  await expect.poll(async () => (await storedClasses(app)).length).toBe(3);
});

test.describe("suggestions", () => {
  const LIBRARY = [
    profile("Plan A", [
      timetable("Eins", [
        subject("MA3", {
          kind: ["Ue"],
          group: "2.2",
          repeat: weekly("monday", "A", "08:00–09:30", "KA.9", "Prof. Zeta"),
        }),
        subject("PHY", {
          group: "4.1",
          repeat: weekly("tuesday", "A", "10:00–12:30", "WE.1", "Prof. Alpha"),
        }),
      ]),
    ]),
    profile("Plan B", [
      timetable("Zwei", [
        subject("PHY", {
          group: "4.1",
          repeat: weekly("tuesday", "G", "10:00–12:30", "WE.1", "Prof. Alpha"),
        }),
        subject("BIO", {
          repeat: weekly("tuesday", "U", "10:00–12:30", "WE.2"),
        }),
        subject("ZOO", {
          repeat: weekly("friday", "U", "13:00–13:30", "WE.2"),
        }),
      ]),
    ]),
  ];

  test.use({ catalog: CATALOG });

  test("come from all profiles, the most used first, then by name", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: LIBRARY });
    await editor.add();
    await editor.field("Fach").click();
    await expect(editor.suggestions).toHaveText(["PHY", "BIO", "MA3", "ZOO"]);
    await editor.field("Raum").click();
    await expect(editor.suggestions).toHaveText(["WE.1", "WE.2", "KA.9"]);
  });

  test("the subject's own groups, rooms and lecturers stand first", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: LIBRARY });
    await editor.add();
    await editor.write("Fach", "MA3");
    await editor.field("Gruppe").click();
    await expect(editor.suggestions).toHaveText(["4.1", "2.2"]);
    await editor.field("Gruppe").press("Tab");
    await editor.press("Übung");
    await editor.press("Vorlesung");
    await editor.field("Gruppe").click();
    await expect(editor.suggestions).toHaveText(["2.2", "4.1"]);
    await editor.field("Raum").click();
    await expect(editor.suggestions).toHaveText(["KA.9", "WE.1", "WE.2"]);
    await editor.field("Lehrperson").click();
    await expect(editor.suggestions).toHaveText(["Prof. Zeta", "Prof. Alpha"]);
  });

  test("are filtered by what is typed, wherever it stands and however it is written", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: LIBRARY });
    await editor.add();
    await editor.field("Lehrperson").fill(" ALPH");
    await expect(editor.suggestions).toHaveText(["Prof. Alpha"]);
    await editor.suggestions.click();
    await expect(editor.field("Lehrperson")).toHaveValue("Prof. Alpha");
  });

  test("name the subjects of the degree program, found by their full name, too", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: EMPTY });
    await editor.add();
    await editor.field("Fach").fill("mathe");
    await expect(editor.suggestions).toHaveCount(0);
    await editor.pick("Studiengang", "B-EI");
    await editor.field("Fach").fill("mathem");
    await expect(editor.suggestions).toHaveText(["MA3Mathematik 3"]);
    await editor.suggestions.click();
    await expect(editor.field("Fach")).toHaveValue("MA3");
    await editor.press("08:00-09:30");
    await editor.press("Hinzufügen");
    await editor.expectClosed();
    await expect
      .poll(async () =>
        (await storedClasses(app)).map((one) => one.degreeProgram),
      )
      .toEqual(["B-EI"]);
  });

  test("the usual times are the university's, and what is used three times", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: LIBRARY });
    await editor.add();
    const times = editor.form
      .getByRole("group", { name: "Übliche Zeiten" })
      .getByRole("button");
    await expect(times).toHaveText([
      "08:00-09:30",
      "09:45-11:15",
      "10:00-12:30",
      "11:30-13:00",
      "14:00-15:30",
      "15:45-17:15",
      "17:30-19:00",
    ]);
    const third = times.nth(2);
    await expect(third).toHaveAttribute("aria-pressed", "false");
    await third.click();
    await expect(third).toHaveAttribute("aria-pressed", "true");
    await expect(editor.field("Beginn")).toHaveValue("10:00");
    await expect(editor.field("Ende")).toHaveValue("12:30");
    await editor.field("Ende").fill("12:31");
    await expect(third).toHaveAttribute("aria-pressed", "false");
  });
});

test("the end follows the start along the usual times, unless it was typed", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: EMPTY });
  await editor.add();
  const [start, end] = [editor.field("Beginn"), editor.field("Ende")];
  await start.fill("08:00");
  await expect(end).toHaveValue("09:30");
  await start.fill("14:00");
  await expect(end).toHaveValue("15:30");
  await start.fill("14:05");
  await expect(end).toHaveValue("15:30");
  await end.fill("16:00");
  await start.fill("11:30");
  await expect(end).toHaveValue("16:00");
});

test("a degree program without its file stays in the list, and can be taken away", async ({
  app,
  editor,
}) => {
  await app.open({
    profiles: [profile("Plan A", [timetable("Eigene", [FULL])])],
  });
  await editor.edit(app.block("MA3"));
  await editor.field("Studiengang").click();
  await expect(editor.options("Studiengang")).toHaveText(["Keiner", "B-XY"]);
  await editor.options("Studiengang").first().click();
  await editor.press("Speichern");
  await editor.expectClosed();
  const { degreeProgram: _, ...rest } = FULL;
  await expect.poll(() => storedClasses(app)).toEqual([rest]);
});

test.describe("listed dates", () => {
  const LIST = subject("SEM", {
    repeat: {
      type: "I",
      dates: [
        { date: "2026-10-21", ...slot("14:00–15:30", "KA.1", "Prof. A") },
        { date: "2026-10-21", ...slot("08:00–09:30", "KA.2") },
        { date: "2026-10-12", ...slot("10:00–11:30") },
      ],
    },
  });
  const day = (name: string) => new RegExp(`\\b${name}\\b`);

  test("are shown by the clock", async ({ app, editor }) => {
    await app.open({
      profiles: [profile("Plan A", [timetable("Eigene", [LIST])])],
    });
    await editor.edit(app.block("SEM").first());
    await expect(editor.dates).toHaveCount(3);
    for (const [i, [date, start, room]] of [
      ["2026-10-12", "10:00", ""],
      ["2026-10-21", "08:00", "KA.2"],
      ["2026-10-21", "14:00", "KA.1"],
    ].entries()) {
      const row = editor.dates.nth(i);
      await expect(editor.field("Datum", row)).toHaveValue(date);
      await expect(editor.field("Beginn", row)).toHaveValue(start);
      await expect(editor.field("Raum", row)).toHaveValue(room);
    }
    await expect(editor.save).toBeDisabled();
  });

  test("the first one is today with the times so far, each next a week later", async ({
    app,
    editor,
  }) => {
    await app.open({ profiles: EMPTY });
    await editor.add();
    await editor.write("Fach", "X");
    await editor.press("08:00-09:30");
    await editor.write("Raum", "KA.7");
    await editor.pick("Wiederholung", REPEATS.I);
    await expect(editor.dates).toHaveCount(0);
    await editor.press("Termin hinzufügen");
    await expect(editor.field("Datum")).toHaveValue("2026-10-21");
    await expect(editor.field("Beginn")).toHaveValue("08:00");
    await expect(editor.field("Raum")).toHaveValue("KA.7");
    await editor.field("Ende").fill("10:00");
    await editor.press("Eine Woche später");
    await editor.press("Hinzufügen");
    await editor.expectClosed();
    await expect
      .poll(async () => (await storedClasses(app))[0].repeat)
      .toEqual(dated(["2026-10-21", "2026-10-28"], "08:00–10:00", "KA.7"));
  });

  test("switching the repeat to and fro loses nothing", async ({
    app,
    editor,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [timetable("Eigene", [LIST])])],
    });
    await editor.edit(app.block("SEM").first());
    await editor.pick("Wiederholung", REPEATS.G);
    await expect(editor.field("Beginn")).toHaveValue("14:00");
    await expect(editor.field("Raum")).toHaveValue("KA.1");
    await expect(editor.save).toBeEnabled();
    await editor.pick("Wiederholung", REPEATS.I);
    await expect(editor.dates).toHaveCount(3);
    await expect(editor.save).toBeDisabled();
  });

  test("a class needs at least one", async ({ app, editor }) => {
    await app.open({ profiles: EMPTY });
    await editor.add();
    await editor.write("Fach", "X");
    await editor.pick("Wiederholung", REPEATS.I);
    await editor.press("Hinzufügen");
    const add = editor.button("Termin hinzufügen");
    await editor.expectProblem(add, PROBLEMS.dates);
    await expect(add).toBeFocused();
  });

  test("each has a day from 2000 to 2099, and its own end after its start", async ({
    app,
    editor,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [timetable("Eigene", [LIST])])],
    });
    await editor.edit(app.block("SEM").first());
    const last = editor.dates.nth(2);
    await editor.field("Datum", last).fill("0026-02-13");
    await editor.field("Ende", editor.dates.nth(1)).fill("08:00");
    await editor.press("Speichern");
    await expect(editor.form.getByText(PROBLEMS.date)).toHaveCount(1);
    await expect(last.getByText(PROBLEMS.date)).toBeVisible();
    await expect(editor.form.getByText(PROBLEMS.time)).toHaveCount(1);
    await expect(editor.dates.nth(1).getByText(PROBLEMS.time)).toBeVisible();
    await expect(editor.field("Beginn", editor.dates.nth(1))).toBeFocused();
    for (const [date, isDay] of [
      ["1999-12-31", false],
      ["2000-01-01", true],
      ["2100-01-01", false],
      ["2099-12-31", true],
      ["", false],
    ] as const) {
      await editor.field("Datum", last).fill(date);
      await expect(last.getByText(PROBLEMS.date), date).toHaveCount(
        isDay ? 0 : 1,
      );
    }
  });

  test("the same date twice is stored once", async ({ app, editor }) => {
    await app.open({ profiles: EMPTY });
    await editor.add();
    await editor.write("Fach", "X");
    await editor.press("08:00-09:30");
    await editor.pick("Wiederholung", REPEATS.I);
    await editor.press("Termin hinzufügen");
    await editor.press("Eine Woche später");
    await editor.field("Datum", editor.dates.nth(1)).fill("2026-10-21");
    await editor.press("Hinzufügen");
    await editor.expectClosed();
    await expect
      .poll(async () => (await storedClasses(app))[0].repeat)
      .toEqual(dated(["2026-10-21"]));
  });

  test("the calendar adds and takes away days, sorted, and leaves the others as they are", async ({
    app,
    editor,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [timetable("Eigene", [LIST])])],
    });
    await editor.edit(app.block("SEM").first());
    await editor.press("Im Kalender wählen");
    const calendar = editor.form.getByRole("grid", { name: "Oktober 2026" });
    const pick = (name: string) =>
      calendar.getByRole("gridcell", { name: day(name) }).click();
    await pick("14. Oktober");
    const dates = () =>
      editor.dates.evaluateAll((rows) =>
        rows.map((row) =>
          [...row.querySelectorAll("input")]
            .slice(0, 2)
            .map((input) => input.value)
            .join(" "),
        ),
      );
    await expect
      .poll(dates)
      .toEqual([
        "2026-10-12 10:00",
        "2026-10-14 14:00",
        "2026-10-21 08:00",
        "2026-10-21 14:00",
      ]);
    await expect(editor.field("Raum", editor.dates.nth(1))).toHaveValue("KA.1");
    await pick("21. Oktober");
    await expect.poll(dates).toEqual(["2026-10-12 10:00", "2026-10-14 14:00"]);
  });

  test("the calendar keeps a mistyped date, to be put right", async ({
    app,
    editor,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [timetable("Eigene", [LIST])])],
    });
    await editor.edit(app.block("SEM").first());
    await editor.field("Datum", editor.dates.nth(0)).fill("0026-10-12");
    await editor.press("Im Kalender wählen");
    await editor.form
      .getByRole("grid", { name: "Oktober 2026" })
      .getByRole("gridcell", { name: day("30. Oktober") })
      .click();
    await expect(editor.dates).toHaveCount(4);
    await expect(editor.field("Datum", editor.dates.nth(0))).toHaveValue(
      "0026-10-12",
    );
  });
});

test.describe("in English", () => {
  test.use({ locale: "en-US" });

  test("the form speaks English", async ({ app }) => {
    await app.open({ profiles: EMPTY });
    await app.button("Groups").click();
    await app.button("Add subject").click();
    const form = app.page.getByRole("dialog", { name: "Add subject" });
    await expect(
      form.getByText("Changes apply to “Eigene” in this profile only."),
    ).toBeVisible();
    for (const name of [
      "Subject",
      "Degree program",
      "Group",
      "Repeats",
      "Day",
      "Start",
      "End",
      "Room",
      "Lecturer",
      "Note",
    ])
      await expect(form.getByLabel(name, { exact: true })).toBeVisible();
    await app.button("Add", form).click();
    await expect(form.getByText("Enter the subject's name.")).toBeVisible();
    await expect(
      form.getByText("Enter a start and an end, the end after the start."),
    ).toBeVisible();
  });
});

test.describe("with the colours of a contrast theme", () => {
  test.use({ contextOptions: { forcedColors: "active" } });

  test("the suggestion that Enter would take is marked", async ({
    app,
    page,
    editor,
  }) => {
    await app.open({ profiles: [profile("Plan A", [BEI3])] });
    await editor.add();
    await editor.field("Fach").click();
    const option = page.getByRole("option").first();
    await expect(option).toBeVisible();
    const box = (await option.boundingBox())!;
    const pixels = async () =>
      page.evaluate(
        async (png) => {
          const answer = await fetch(`data:image/png;base64,${png}`);
          const image = await createImageBitmap(await answer.blob());
          const canvas = new OffscreenCanvas(image.width, image.height);
          const context = canvas.getContext("2d")!;
          context.drawImage(image, 0, 0);
          return [
            ...context.getImageData(0, 0, image.width, image.height).data,
          ];
        },
        (await page.screenshot({ clip: box })).toString("base64"),
      );
    const before = await pixels();
    await editor.field("Fach").press("ArrowDown");
    await expect(option).toHaveAttribute("aria-selected", "true");
    const after = await pixels();
    const changed = after.filter((one, i) => Math.abs(one - before[i]) > 64);
    expect(changed.length).toBeGreaterThan(100);
  });
});

test("a screen reader and voice control tell apart which date each button removes", async ({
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
  await editor.edit(app.block("SEM"));
  await expect(editor.dates).toHaveCount(3);
  const list = await editor.form
    .getByRole("list", { name: "Termine" })
    .ariaSnapshot();
  const removes = list.match(/button "[^"]*entfernen[^"]*"/g) ?? [];
  expect(removes).toHaveLength(3);
  expect(new Set(removes).size).toBe(3);
});
