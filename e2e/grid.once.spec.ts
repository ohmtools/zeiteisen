import { expect, test, WITHOUT_MOTION } from "./app";
import {
  BEI3,
  CATALOG,
  dated,
  DATES,
  profile,
  subject,
  timetable,
  weekly,
} from "./data";
import { CROWDED, details, FULL_CLASS, HALVES, OTHERS, plan } from "./grid";
import { comeBackAt, weekButton } from "./time";

test.use(WITHOUT_MOTION);

test.describe("what a screen reader hears of a class", () => {
  test("name, kinds, group and room as written, then day, time and timetable", async ({
    app,
  }) => {
    await app.open({ profiles: [profile("Plan A", [BEI3])] });
    await expect(app.block("MA3 SU")).toHaveAccessibleName(
      "MA3 SU KA.101 Mo, 08:00–09:30, BEI3",
    );
    await expect(app.block("MA3 Ue · 2.1")).toHaveAccessibleName(
      "MA3 Ue · 2.1 KA.102 Di, 10:00–11:30, BEI3",
    );
  });

  test("under “Sonstige” day and time are written, only the timetable is added", async ({
    app,
  }) => {
    await app.open({ profiles: plan(OTHERS) });
    await expect(app.block("FRUEH")).toHaveAccessibleName(
      "FRUEH SU Di 07:00–08:30 WE.101 BEI3",
    );
    await expect(app.block("BLOCK")).toHaveAccessibleName(
      "BLOCK SU 10:00–11:30 BEI3",
    );
    await expect(app.block("SAM")).toHaveAccessibleName(
      "SAM SU Sa., 24.10. 09:00–12:00 WE.103 BEI3",
    );
  });

  test("a class the notes link to says so", async ({ app }) => {
    await app.open({
      profiles: [profile("Plan A", [BEI3])],
      notes: "Blatt 3 @[MA3 SU]",
    });
    await expect(app.block("MA3 SU")).toHaveAccessibleName(
      /, BEI3, In den Notizen erwähnt$/,
    );
    await expect(app.block("PHY SU")).toHaveAccessibleName(/, BEI3$/);
  });

  test("several classes in one block: when they are, and which", async ({
    app,
    page,
  }) => {
    await page.setViewportSize({ width: 834, height: 1194 });
    await app.open({ profiles: plan(CROWDED), notes: "@[PHY SU]" });
    await expect(app.block("Mehrere")).toHaveAccessibleName(
      "Mehrere Termine, Mi, 08:00–10:30: ELT, PHY, In den Notizen erwähnt",
    );
  });
});

test.describe("a class's details", () => {
  test.use({
    catalog: { ...CATALOG, "degrees/B-EI.degree": HALVES },
  });

  test("say all that is known, the name in full and in the general view the rhythm", async ({
    app,
  }) => {
    await app.open({ profiles: plan([FULL_CLASS]) });
    await app.block("MA3/B").click();
    const shown = details(app);
    await expect(
      shown.getByRole("heading", { name: "Mathematik 3 / B" }),
    ).toBeVisible();
    for (const text of [
      "MA3/B",
      "Vorlesung",
      "Übung",
      "Gruppe 2.1",
      "Mi 09:45–11:15",
      "Ungerade Kalenderwochen · läuft gerade",
      "Prof. Gauß",
      "KA.101 · Keßlerplatz",
      "Findet nur statt, wenn sich genug Studierende anmelden.",
      "Taschenrechner mitbringen",
    ])
      await expect(shown.getByText(text, { exact: true })).toBeVisible();
    await expect(shown.getByText(/^Nur auf Anfrage/)).toBeVisible();
    await expect(shown.getByText("BEI3")).toHaveCount(0);
    await expect(shown.getByRole("link")).toHaveText(["Karte"]);
    await expect(shown.getByRole("link")).toHaveAttribute("target", "_blank");
    await expect(shown.getByRole("button")).toHaveText([
      "Modulbeschreibung",
      "In den Notizen erwähnen",
      "Termin ausschalten",
      "Termin bearbeiten",
      "Termin kopieren",
      "In der Gruppenwahl zeigen",
    ]);
  });

  test("in the general view name no week: neither “on now” nor a note for one day", async ({
    app,
  }) => {
    await app.open({ profiles: plan([FULL_CLASS]) });
    await app.tab("Allgemein").click();
    await app.block("MA3/B").click();
    await expect(
      details(app).getByText("Ungerade Kalenderwochen", { exact: true }),
    ).toBeVisible();
    await expect(app.button("In den Notizen erwähnen")).toHaveCount(0);
  });

  test("the module's description writes numbers as the language does", async ({
    app,
  }) => {
    await app.open({ profiles: plan([FULL_CLASS]) });
    await app.block("MA3/B").click();
    await app.button("Modulbeschreibung").click();
    const module = app.page.getByRole("dialog", { name: "Mathematik 3" });
    for (const text of [
      "Kürzel: MA3",
      "Vorlesung: 2,5",
      "Übung: 1",
      "Praktikum: 0,5",
      "LP / ECTS",
      "7,5",
      "Reihen und Integrale",
      "Klausur, 90 Minuten",
    ])
      await expect(module.getByText(text, { exact: true })).toBeVisible();
  });
});

test("a class without a module, building, lecturer and rhythm has only its code and time", async ({
  app,
}) => {
  await app.open({
    profiles: plan([
      subject("XY", { repeat: weekly("monday", "A", "10:00–11:30") }),
    ]),
  });
  await app.block("XY").click();
  await expect(details(app).getByText("XY", { exact: true })).toHaveCount(1);
  await expect(
    details(app).getByText("Mo 10:00–11:30", { exact: true }),
  ).toBeVisible();
  await expect(app.button("Modulbeschreibung")).toHaveCount(0);
  await expect(details(app).getByRole("link")).toHaveCount(0);
});

test("a class on single dates names the shown one in its week, all of them in the general view", async ({
  app,
}) => {
  await app.open({
    profiles: plan([
      subject("LAB", {
        repeat: dated(
          ["2026-10-22", "2026-10-29", "2026-11-05"],
          "10:00–12:00",
        ),
      }),
    ]),
  });
  await app.block("LAB").click();
  await expect(details(app).getByText("Do., 22.10. 10:00–12:00")).toBeVisible();
  await app.page.keyboard.press("Escape");
  await app.tab("Allgemein").click();
  await expect(app.block("LAB")).toHaveAccessibleName(
    "LAB SU 3 Termine 10:00–12:00 BEI3",
  );
  await app.block("LAB").click();
  await expect(
    details(app).getByText("Do., 22.10., Do., 29.10., Do., 5.11. 10:00–12:00"),
  ).toBeVisible();
});

test("“on now” begins with the first minute and is gone with the last", async ({
  app,
}) => {
  await app.open({
    profiles: plan([
      subject("PHY", { repeat: weekly("wednesday", "A", "09:00–10:30") }),
    ]),
  });
  await app.block("PHY").click();
  const running = details(app).getByText("läuft gerade");
  await expect(running).toBeVisible();
  await comeBackAt(app, "2026-10-21T10:30:00+02:00");
  await expect(running).toHaveCount(0);
  await comeBackAt(app, "2026-10-21T09:00:00+02:00");
  await expect(running).toBeVisible();
  await comeBackAt(app, "2026-10-21T08:59:00+02:00");
  await expect(running).toHaveCount(0);
});

test("a class of one half of the semester says in amber that its dates are unclear", async ({
  app,
}) => {
  await app.open({
    profiles: plan([
      subject("HALB", { repeat: weekly("monday", "SH1", "10:00–11:30") }),
    ]),
  });
  await expect(app.block("HALB")).toContainText("Zeitraum unklar");
  await app.block("HALB").click();
  await expect(details(app).getByText("Erste Semesterhälfte")).toBeVisible();
  const warning = details(app).getByText("Zeitraum unklar");
  const amber = await warning.evaluate((one) => getComputedStyle(one).color);
  const plain = await details(app)
    .getByText("Erste Semesterhälfte")
    .evaluate((one) => getComputedStyle(one).color);
  expect(amber).not.toBe(plain);
});

test("the general view writes the rhythm on a class, the week does not", async ({
  app,
}) => {
  await app.open({
    profiles: plan([
      subject("UNG", { repeat: weekly("monday", "U", "08:00–09:30", "WE.1") }),
      subject("VIER", { repeat: weekly("tuesday", "U1", "08:00–09:30") }),
      subject("IMMER", { repeat: weekly("wednesday", "A", "08:00–09:30") }),
    ]),
  });
  await expect(app.block("UNG")).toBeVisible();
  await expect(app.block("UNG")).not.toContainText("ungerade KW");
  await app.tab("Allgemein").click();
  await expect(app.block("UNG SU WE.1 ungerade KW")).toBeVisible();
  await expect(app.block("VIER SU U1")).toBeVisible();
  await expect(app.block("IMMER SU Mi")).toBeVisible();
});

test("the filter hides the other weeks' classes, never a four-week rhythm", async ({
  app,
}) => {
  await app.open({
    profiles: plan([
      subject("GER", { repeat: weekly("monday", "G", "08:00–09:30") }),
      subject("UNG", { repeat: weekly("tuesday", "U", "08:00–09:30") }),
      subject("VIER", { repeat: weekly("wednesday", "U1", "08:00–09:30") }),
      subject("TAG", { repeat: dated(["2026-10-22"]) }),
    ]),
  });
  await app.tab("Allgemein").click();
  await expect(app.tab("Alle Wochen")).toHaveAttribute("aria-selected", "true");
  const expectShown = async (...names: string[]) => {
    for (const name of ["GER", "UNG", "VIER", "TAG"])
      await expect(app.block(name)).toHaveCount(names.includes(name) ? 1 : 0);
  };
  await expectShown("GER", "UNG", "VIER", "TAG");
  await app.tab("Gerade KW").click();
  await expectShown("GER", "VIER", "TAG");
  await app.tab("Ungerade KW").click();
  await expectShown("UNG", "VIER", "TAG");
  await app.tab("Woche").click();
  await expectShown("UNG", "TAG");
  await app.tab("Allgemein").click();
  await expect(app.tab("Ungerade KW")).toHaveAttribute("aria-selected", "true");
});

test.describe("an all-day event", () => {
  const events = [
    {
      title: { de: "Anmeldung zur Prüfung", en: "Exam registration" },
      description: { de: "im Portal", en: "online" },
      startDate: "2026-10-19",
      endDate: "2026-10-30",
      noLectures: false,
    },
    {
      title: { de: "Hochschultag", en: "University day" },
      startDate: "2026-10-21",
      noLectures: true,
    },
  ];

  test("runs over its days, a day without lectures comes first and counts the rest", async ({
    app,
    page,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [BEI3])],
      dates: { ...DATES, events },
    });
    const chip = (days: string) =>
      app.grid.getByRole("button", { name: new RegExp(`^Ganztägig: ${days}`) });
    await expect(chip("Mo, Di")).toContainText("Anmeldung zur Prüfung");
    await expect(chip("Do, Fr, Sonstige")).toBeVisible();
    await expect(chip("Mi")).toHaveAccessibleName(
      "Ganztägig: Mi Hochschultag 1 weiterer ganztägiger Termin",
    );
    await chip("Mi").click();
    const list = page.getByRole("dialog", { name: "Ganztägig: Mi" });
    await expect(
      list.getByRole("heading", { name: "Ganztägig: Mi" }),
    ).toBeVisible();
    await expect(
      list.getByText("Vorlesungsfrei, Vorlesungen entfallen · 21.10."),
    ).toBeVisible();
    await expect(list.getByText("im Portal · 19.–30.10.")).toBeVisible();
    await expect(app.grid.getByText("Vorlesungsfrei")).toHaveCount(1);
    await expect(app.block("PHY SU")).toHaveCount(0);
  });

  test("the row stands there without one, too, and says why it is empty", async ({
    app,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [BEI3])],
      dates: { ...DATES, events: [] },
    });
    await expect(app.grid.getByText("Keine ganztägigen Termine")).toBeVisible();
    await app.tab("Allgemein").click();
    await expect(app.grid.getByText("Unabhängig von der Woche")).toBeVisible();
  });
});

test.describe("an empty week", () => {
  const card = (name: string) => ({ name, exact: true });

  test("names the date of the next classes, and their week on the button", async ({
    app,
  }) => {
    await app.open({
      profiles: plan([subject("SEM", { repeat: dated(["2026-11-12"]) })]),
    });
    await expect(
      app.grid.getByRole("heading", card("Keine Termine in dieser Woche")),
    ).toBeVisible();
    await expect(
      app.grid.getByText("Die nächsten Termine sind ab Do., 12.11."),
    ).toBeVisible();
    await app.button("Zur Woche ab 9.11.").click();
    await expect(weekButton(app, 46)).toBeVisible();
    await expect(app.block("SEM")).toBeVisible();
    await expect(app.grid.getByRole("heading")).toHaveCount(0);
  });

  test("names only the week of a class without a date of its own", async ({
    app,
  }) => {
    await app.open({
      profiles: plan([
        subject("BLOCK", { repeat: weekly("other", "G", "08:00–09:30") }),
      ]),
    });
    await expect(
      app.grid.getByText("Die nächsten Termine sind in der Woche ab 26.10."),
    ).toBeVisible();
  });

  test("offers nothing where nothing follows", async ({ app }) => {
    await app.open({
      profiles: plan([subject("SEM", { repeat: dated(["2026-10-12"]) })]),
    });
    await expect(
      app.grid.getByText("Danach folgen keine Termine mehr."),
    ).toBeVisible();
    await expect(app.button(/^Zur Woche/)).toHaveCount(0);
  });
});

const EMPTY = [profile("Leer"), profile("Zu", [], true)];

test("a profile without timetables names itself and the way to one", async ({
  app,
}) => {
  await app.open({ profiles: EMPTY, active: "Leer" });
  await expect(
    app.grid.getByRole("heading", {
      name: "„Leer“ hat noch keine Stundenpläne",
    }),
  ).toBeVisible();
  await app.button("Stundenplan hinzufügen", app.grid).click();
  await expect(app.dialog).toBeVisible();
});

test("a locked profile without timetables has no button for one", async ({
  app,
}) => {
  await app.open({ profiles: EMPTY, active: "Zu" });
  await expect(app.grid.getByRole("heading", { name: /„Zu“/ })).toBeVisible();
  await expect(app.button("Stundenplan hinzufügen")).toHaveCount(0);
});

test("a locked profile's classes can be read and mentioned, not changed", async ({
  app,
}) => {
  await app.open({ profiles: plan(BEI3.subjects.subjects, true) });
  await app.block("MA3 SU").click();
  await expect(details(app).getByRole("button")).toHaveText([
    "In den Notizen erwähnen",
    "In der Gruppenwahl zeigen",
  ]);
});

test("a class switched off in its details leaves the grid", async ({ app }) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.block("MA3 Ue · 2.1").click();
  await app.button("Termin ausschalten").click();
  await expect(app.block("MA3 Ue · 2.1")).toHaveCount(0);
  await expect(details(app)).toHaveCount(0);
  await expect(app.block("MA3 Ue · 2.2")).toBeVisible();
});

test("a press in the details counts before the part it needs has loaded", async ({
  app,
  page,
}) => {
  const first = await (await page.request.get("/")).text();
  let release = () => {};
  const released = new Promise<void>((done) => (release = done));
  await page.route("**/*.js", async (route) => {
    const file = new URL(route.request().url()).pathname.split("/").at(-1)!;
    if (!first.includes(file)) await released;
    await route.continue();
  });
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  // Details that are such a part themselves open later.
  await app.block("MA3 SU").click();
  const edit = app.button("Termin bearbeiten");
  if (!(await edit.isVisible())) release();
  await edit.click();
  release();
  await expect(app.dialog.getByLabel("Raum", { exact: true })).toHaveValue(
    "KA.101",
  );
});

test("details of a class another tab removes close, for good", async ({
  app,
  context,
}) => {
  const [first, ...rest] = BEI3.subjects.subjects;
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.block("MA3 SU").click();
  await expect(details(app)).toBeVisible();
  const other = await context.newPage();
  await other.goto("/");
  const store = (profiles: unknown) =>
    other.evaluate(
      (text) => localStorage.setItem("tt.profiles.v1", text),
      JSON.stringify(profiles),
    );
  await store(plan(rest));
  await expect(details(app)).toHaveCount(0);
  await expect(app.block("MA3 SU")).toHaveCount(0);
  await store(plan([first!, ...rest]));
  await expect(app.block("MA3 SU")).toBeVisible();
  await expect(details(app)).toHaveCount(0);
});

test("the same class twice is shown twice", async ({ app }) => {
  const twice = subject("MA3", {
    repeat: weekly("monday", "A", "08:00–09:30", "KA.101"),
  });
  await app.open({
    profiles: [
      profile("Plan A", [
        timetable("Eins", [twice, twice]),
        timetable("Zwei", [twice]),
      ]),
    ],
  });
  await expect(app.block("MA3")).toHaveCount(3);
});

test("the list of single dates goes by date, before the classes without one", async ({
  app,
}) => {
  const exam = (name: string, date: string) =>
    subject(name, { repeat: dated([date]) });
  await app.open({
    profiles: plan([
      exam("SPAET", "2027-01-11"),
      exam("FRUEH", "2026-11-13"),
      subject("OHNE", { repeat: weekly("other", "A", "08:00–09:30") }),
      exam("MITTE", "2026-12-01"),
    ]),
  });
  await app.tab("Allgemein").click();
  await expect(app.block("OHNE")).toBeVisible();
  await expect(app.grid.getByRole("button")).toHaveText([
    /^OHNE/,
    /^FRUEH/,
    /^MITTE/,
    /^SPAET/,
  ]);
});

test("today is named as the current date, a week later no day is", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  const today = page.locator("[aria-current=date]");
  await expect(today).toHaveText("21");
  await app.button("Nächste Woche").click();
  await expect(weekButton(app, 44)).toBeVisible();
  await expect(today).toHaveCount(0);
});

test("the calendar of the weeks says to a screen reader which week is shown", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.button("Nächste Woche").click();
  await app.button("Nächste Woche").click();
  await weekButton(app, 45).press("Enter");
  const calendar = page.getByRole("dialog", { name: "Woche wählen" });
  await expect(calendar.getByText("November 2026")).toBeVisible();
  await expect(
    calendar.getByRole("gridcell", { selected: true }).first(),
  ).toHaveAccessibleName(/\b[2-8]\. November 2026/, { timeout: 1500 });
  // The week that is shown can be picked, too.
  await calendar.getByRole("gridcell", { name: /\b4\. November/ }).click();
  await expect(calendar).toHaveCount(0);
  await expect(weekButton(app, 45)).toBeVisible();
});

test("who leafs through the weeks with a screen reader hears which one is shown", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.button("Nächste Woche").press("Enter");
  await expect(weekButton(app, 44)).toBeVisible();
  await expect(app.button("Nächste Woche")).toBeFocused();
  await expect(
    page
      .locator("[aria-live=polite], [aria-live=assertive], [role=status]")
      .filter({ hasText: "KW 44" }),
  ).toHaveCount(1, { timeout: 1500 });
});

test.describe("in English", () => {
  test.use({ locale: "en-GB", catalog: CATALOG });

  test("grid, bar and details speak English", async ({ app, page }) => {
    await app.open({
      profiles: [profile("Plan A", [BEI3])],
      notes: "Sheet 3 @[MA3 SU]",
    });
    await expect(
      app.button(/^This week ?CW 43 ?· ?10\/19–10\/25$/),
    ).toBeVisible();
    await expect(app.block("SEM S Sat, 10/24 08:00–09:30 BEI3")).toBeVisible();
    await expect(
      app.grid.getByRole("button", {
        name: "All day: Thu, Fri Re-registration",
      }),
    ).toBeVisible();
    await expect(
      app.grid.getByText("Other", { exact: true }).filter({ visible: true }),
    ).toHaveCount(1);
    await app.block("MA3 SU KA.101 Mon, 08:00–09:30, BEI3").click();
    const shown = page.getByRole("dialog", { name: "Class", exact: true });
    await expect(
      shown.getByRole("heading", { name: "Mathematics 3" }),
    ).toBeVisible();
    await expect(shown.getByRole("button")).toHaveText([
      /Go to note$/,
      "Module description",
      "Switch class off",
      "Edit class",
      "Copy class",
      "Show in groups",
    ]);
    await page.keyboard.press("Escape");
    await app.tab("General").click();
    for (const filter of ["All weeks", "Even weeks", "Odd weeks"])
      await expect(app.tab(filter)).toBeVisible();
    await expect(app.block("PHY Pr · 2.1")).toContainText("odd weeks");
  });
});

test("“Vorlesungsfrei” says to a screen reader which day it is, as its place says to the eye", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  // In the second week from now Tuesday is a holiday.
  for (let i = 0; i < 2; i++) await app.button("Nächste Woche").click();
  await expect(app.grid.getByText("Vorlesungsfrei")).toBeVisible();
  const lines = (await app.grid.ariaSnapshot()).split("\n");
  const indent = (line: string) => line.search(/\S/);
  const at = lines.findIndex((line) => line.includes("Vorlesungsfrei"));
  // The text itself and what it stands in
  const heard = [lines[at]];
  for (let i = at - 1, depth = indent(lines[at]); i >= 0; i--)
    if (indent(lines[i]) < depth) {
      heard.push(lines[i]);
      depth = indent(lines[i]);
    }
  expect(heard.join("\n")).toMatch(/\bDi\b/);
});

test("beside the open groups, where the last class was switched off, the card offers no button that does nothing", async ({
  app,
  page,
}) => {
  const PHY = subject("PHY", {
    repeat: weekly("wednesday", "A", "09:00–10:30"),
  });
  await app.open({ profiles: [profile("Plan A", [timetable("BEI3", [PHY])])] });
  await app.openPanel("Gruppen");
  await app.button("Alle Termine ohne Gruppe").click();
  await expect(
    app.grid.getByText("Alle Termine sind ausgeschaltet"),
  ).toBeVisible();
  const way = app.button("Gruppen öffnen", app.grid);
  // Either it is not there, or it leads into the panel.
  if (await way.count()) {
    await way.click();
    const focused = page
      .getByRole("region", { name: "Gruppen" })
      .locator(":focus");
    await expect(focused).toHaveCount(1);
  }
});

test("the way to the groups goes with its press, but not the focus", async ({
  app,
  page,
}) => {
  const PHY = subject("PHY", {
    repeat: weekly("wednesday", "A", "09:00–10:30"),
  });
  await app.open({ profiles: [profile("Plan A", [timetable("BEI3", [PHY])])] });
  await app.openPanel("Gruppen");
  await app.button("Alle Termine ohne Gruppe").click();
  await app.button("Gruppen").first().click();
  const way = app.button("Gruppen öffnen", app.grid);
  await way.press("Enter");
  await expect(way).toHaveCount(0);
  await expect(page.locator("body")).not.toBeFocused();
  await expect(page.locator(":focus")).toHaveCount(1);
});
