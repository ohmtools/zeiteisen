import { expect, test, type App } from "./app";
import { CATALOG, DATES, DEGREE, LOCATIONS, type Stored } from "./data";
import {
  catalogRead,
  file,
  MISSING,
  OWN_DATES,
  PLAN_A,
  refuse,
  section,
  serve,
  storedJson,
} from "./data-tools";

const NO_UPDATES =
  "Der Katalog aktualisiert sie nicht mehr, bis du wieder zum Katalog wechselst.";
const REFUSED =
  "Dein Browser hat das Speichern abgelehnt; die Änderung ist nach dem Neuladen weg.";
const HINT =
  "Eigene Termine und Standorte ersetzen die des Katalogs, eigene Studiengänge die gleichnamigen. Der Katalog ändert sie nie.";

const DATES_ROW = /^Katalog-Termine verwenden/;
const LOCATIONS_ROW = /^Katalog-Standorte verwenden/;

const openFiles = async (app: App, stored: Stored = {}) => {
  await app.open({ profiles: [PLAN_A], ...stored });
  await app.openSettings("Eigene Dateien");
};
const toast = (app: App, text: string | RegExp) =>
  expect(app.toasts.getByText(text)).toBeVisible();

const load = (app: App) => app.button("Studiengänge laden…");

test.use({ catalog: CATALOG });

test.describe("dates", () => {
  test("own dates replace the catalog's, say so and stay the user's", async ({
    app,
    context,
    page,
  }) => {
    await openFiles(app);
    await expect(app.page.getByText(HINT)).toHaveCount(0);
    await app.upload(
      app.button("Termine laden…"),
      file("termine.json", OWN_DATES),
    );
    await toast(app, "Globale Termine geladen.");
    await toast(app, NO_UPDATES);
    const row = app.button(DATES_ROW);
    await expect(row).toHaveAccessibleName(
      "Katalog-Termine verwenden eigene Datei",
    );
    await expect(page.getByText(HINT)).toBeVisible();
    expect(await storedJson(app, "tt.dates.v1")).toEqual(OWN_DATES);
    expect(await storedJson(app, "tt.sources.v1")).toMatchObject({
      datesManual: true,
    });

    await serve(context, {
      ...CATALOG,
      "dates.json": { ...DATES, year: 2027 },
    });
    await page.reload();
    await catalogRead(app);
    expect(await storedJson(app, "tt.dates.v1")).toEqual(OWN_DATES);
    await expect(page.getByText("Eigener Tag").first()).toBeVisible();
  });

  test("another file may follow, and the catalog's dates come back on request", async ({
    app,
  }) => {
    await openFiles(app);
    await app.upload(
      app.button("Termine laden…"),
      file("termine.json", OWN_DATES),
    );
    const other = { ...OWN_DATES, lectureEnd: "2027-02-05" };
    await app.upload(
      app.button("Andere Datei laden… (Termine)"),
      file("termine.json", other),
    );
    await expect.poll(() => storedJson(app, "tt.dates.v1")).toEqual(other);
    await app.button(DATES_ROW).click();
    await toast(app, "Globale Termine aus dem Katalog aktualisiert.");
    await expect(app.button("Termine laden…")).toBeVisible();
    expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
    expect(await storedJson(app, "tt.sources.v1")).toMatchObject({
      dates: { path: "dates.json" },
      datesManual: false,
    });
  });

  test.describe("without an answer", () => {
    test.use({ expectedErrors: MISSING });

    test("own dates stay where the catalog does not answer", async ({
      app,
      context,
    }) => {
      await openFiles(app, {
        raw: { "tt.sources.v1": '{"dates":null,"datesManual":true}' },
      });
      await context.route("**/catalog/**", (route) => route.abort());
      await app.button(DATES_ROW).click();
      await toast(
        app,
        "dates.json konnte nicht aus dem Katalog geladen werden.",
      );
      await expect(app.button(DATES_ROW)).toBeVisible();
      expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
      expect(await storedJson(app, "tt.sources.v1")).toMatchObject({
        datesManual: true,
      });
    });
  });

  test("events that end before they start are named, the file counts", async ({
    app,
  }) => {
    await openFiles(app);
    const events = [
      { ...OWN_DATES.events[0], endDate: "2026-10-20" },
      DATES.events[0],
    ];
    await app.upload(
      app.button("Termine laden…"),
      file("termine.json", { ...OWN_DATES, events }),
    );
    await toast(app, "Nicht angezeigt, weil das Ende vor dem Beginn liegt:");
    await toast(app, "Eigener Tag");
    await expect(app.button(DATES_ROW)).toBeVisible();
  });
});

test.describe("refused files", () => {
  const broken = [
    {
      rule: "no JSON",
      row: "Termine laden…",
      upload: file("termine.json", "{"),
      message: "termine.json: kann nicht gelesen werden.",
    },
    {
      rule: "dates of another form, with the place",
      row: "Termine laden…",
      upload: file("termine.json", {
        ...OWN_DATES,
        lectureEnd: "2026-10-01",
      }),
      message:
        "termine.json: entspricht nicht dem erwarteten Format für globale Termine:",
      detail: "lectureEnd: darf nicht vor lectureStart liegen",
    },
    {
      rule: "locations of another form",
      row: "Standorte laden…",
      upload: file("orte.json", { locations: [{}] }),
      message:
        "orte.json: entspricht nicht dem erwarteten Format für Standorte:",
    },
    {
      rule: "no location at all",
      row: "Standorte laden…",
      upload: file("orte.json", { locations: [] }),
      message: "orte.json: enthält keine Standorte.",
    },
    {
      rule: "a degree program of another form",
      row: "Studiengänge laden…",
      upload: file("B-X.degree", { subjects: [{}] }),
      message:
        "B-X.degree: entspricht nicht dem erwarteten Format für Studiengänge:",
    },
    {
      rule: "a degree program without a subject",
      row: "Studiengänge laden…",
      upload: file("B-X.degree", { subjects: [] }),
      message: "B-X.degree: enthält keine Fächer.",
    },
  ];
  for (const { rule, row, upload, message, detail } of broken) {
    test(`${rule}: the reason is said, nothing changes`, async ({ app }) => {
      await openFiles(app);
      await catalogRead(app);
      await app.upload(app.button(row), upload);
      await toast(app, message);
      if (detail) await toast(app, detail);
      await expect(app.button(row)).toBeVisible();
      expect(await app.stored("tt.locations.v1")).toBeNull();
      expect(await app.stored("tt.degrees.v1")).toBeNull();
      expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
    });
  }

  test("the same file can be chosen again after it was refused", async ({
    app,
  }) => {
    await openFiles(app);
    const row = app.button("Standorte laden…");
    await app.upload(row, file("orte.json", "{"));
    await toast(app, "orte.json: kann nicht gelesen werden.");
    await app.upload(row, file("orte.json", LOCATIONS));
    await toast(app, "Standorte geladen.");
  });
});

test("the file pickers offer only their own kind, degree programs several at once", async ({
  app,
  page,
}) => {
  await openFiles(app);
  for (const [row, accept, several] of [
    ["Termine laden…", /\.json/, false],
    ["Standorte laden…", /\.json/, false],
    ["Studiengänge laden…", /^\.degree$/, true],
  ] as const) {
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      app.button(row).click(),
    ]);
    expect(chooser.isMultiple()).toBe(several);
    expect(await chooser.element().getAttribute("accept")).toMatch(accept);
  }
});

test("own locations replace the catalog's as a whole, until the catalog's are wanted again", async ({
  app,
}) => {
  await openFiles(app);
  const own = {
    locations: [
      { code: "WE", name: "Wassertor", mapsUrl: "https://maps.example.org/we" },
    ],
  };
  await app.upload(app.button("Standorte laden…"), file("orte.json", own));
  await toast(app, "Standorte geladen.");
  await toast(app, NO_UPDATES);
  await expect(app.button(LOCATIONS_ROW)).toHaveAccessibleName(
    "Katalog-Standorte verwenden eigene Datei",
  );
  expect(await storedJson(app, "tt.locations.v1")).toEqual(own);
  await app.upload(
    app.button("Andere Datei laden… (Standorte)"),
    file("orte.json", LOCATIONS),
  );
  await expect
    .poll(() => storedJson(app, "tt.locations.v1"))
    .toEqual(LOCATIONS);
  await app.button(LOCATIONS_ROW).click();
  await toast(app, "Standorte kommen wieder aus dem Katalog.");
  await expect(app.button("Standorte laden…")).toBeVisible();
  expect(await storedJson(app, "tt.locations.v1")).toBeNull();
});

test("while the catalog is ignored there is no way back to its files, but to another own one", async ({
  app,
}) => {
  await openFiles(app, {
    raw: {
      "tt.catalogmode.v1": '"ignore"',
      "tt.sources.v1": '{"dates":null,"datesManual":true}',
      "tt.locations.v1": JSON.stringify(LOCATIONS),
    },
  });
  await expect(app.button(DATES_ROW)).toBeDisabled();
  await expect(app.button(LOCATIONS_ROW)).toBeDisabled();
  await app.upload(
    app.button("Andere Datei laden… (Termine)"),
    file("termine.json", OWN_DATES),
  );
  await expect.poll(() => storedJson(app, "tt.dates.v1")).toEqual(OWN_DATES);
});

test.describe("degree programs", () => {
  const confirm = (app: App) => app.button("Laden", app.dialog.last());
  const names = (app: App) =>
    app.page.getByRole("dialog", { name: "Namen deiner Studiengänge" });

  test("each gets the name that classes use, taken from its file", async ({
    app,
    page,
  }) => {
    await openFiles(app);
    await catalogRead(app);
    await app.upload(
      load(app),
      file("b-ei.degree", DEGREE),
      file("Neu.degree", DEGREE),
    );
    const first = page.getByLabel("Name von b-ei");
    await expect(first).toBeFocused();
    await expect(first).toHaveValue("b-ei");
    await expect(first).toHaveAccessibleDescription(
      "Ersetzt den Studiengang „B-EI“ des Katalogs.",
    );
    await page.getByLabel("Name von Neu").fill("B-NEU");
    await confirm(app).click();
    await toast(app, "2 Studiengänge geladen.");
    await toast(app, /^Jeder ersetzt den gleichnamigen Studiengang/);
    await expect(app.button(/^Studiengänge hinzufügen/)).toHaveAccessibleName(
      "Studiengänge hinzufügen… 2 eigene",
    );
    expect(await storedJson(app, "tt.degrees.v1")).toEqual([
      { name: "B-EI", data: DEGREE },
      { name: "B-NEU", data: DEGREE },
    ]);
  });

  test("a name that cannot be one, or stands twice, is refused at its field", async ({
    app,
    page,
  }) => {
    await openFiles(app);
    await app.upload(
      load(app),
      file("A.degree", DEGREE),
      file("B.degree", DEGREE),
    );
    const second = page.getByLabel("Name von B");
    await second.fill(" a ");
    await expect(second).toHaveAttribute("aria-invalid", "true");
    await expect(second).toHaveAccessibleDescription(
      "Eine andere Datei hat schon diesen Namen.",
    );
    await expect(confirm(app)).toBeDisabled();
    await second.press("Enter");
    await expect(names(app)).toBeVisible();
    await second.fill("");
    await expect(confirm(app)).toBeDisabled();
    await second.fill("a/b");
    await expect(second).toHaveAttribute("aria-invalid", "true");
    await second.fill("C");
    await second.press("Enter");
    await toast(app, "2 Studiengänge geladen.");
  });

  test("one of the same name, whatever its case, takes the place of the one before", async ({
    app,
    page,
  }) => {
    await openFiles(app, {
      raw: {
        "tt.degrees.v1": JSON.stringify([
          { name: "B-X", data: DEGREE },
          { name: "B-Y", data: DEGREE },
        ]),
      },
    });
    const newer = { subjects: [{ ...DEGREE.subjects[0], lp: 7 }] };
    await app.upload(
      app.button(/^Studiengänge hinzufügen/),
      file("b-x.degree", newer),
    );
    await expect(page.getByLabel("Name von b-x")).toHaveAccessibleDescription(
      "Ersetzt deinen unter diesem Namen geladenen Studiengang.",
    );
    await confirm(app).click();
    await toast(app, "1 Studiengang geladen.");
    expect(await storedJson(app, "tt.degrees.v1")).toEqual([
      { name: "B-Y", data: DEGREE },
      { name: "b-x", data: newer },
    ]);
  });

  test("a broken file among good ones is named, the good ones go on", async ({
    app,
    page,
  }) => {
    await openFiles(app);
    await app.upload(
      load(app),
      file("A.degree", "{"),
      file("B.degree", DEGREE),
    );
    await toast(app, "A.degree: kann nicht gelesen werden.");
    await expect(page.getByLabel("Name von B")).toBeVisible();
    await expect(page.getByLabel("Name von A")).toHaveCount(0);
    await app.button("Abbrechen", names(app)).click();
    await expect(names(app)).toHaveCount(0);
    expect(await app.stored("tt.degrees.v1")).toBeNull();
  });

  test("they are removed one by one or all at once, at once", async ({
    app,
    page,
  }) => {
    await openFiles(app, {
      raw: {
        "tt.degrees.v1": JSON.stringify(
          ["B-X", "B-Y", "B-Z"].map((name) => ({ name, data: DEGREE })),
        ),
      },
    });
    await app.button("Eigene Studiengänge entfernen…").click();
    const list = page.getByRole("dialog", { name: "Eigene Studiengänge" });
    await expect(list.getByRole("listitem")).toHaveCount(3);
    await expect(list.getByText("Fächer: 1")).toHaveCount(3);
    await app.button("B-X entfernen", list).click();
    await toast(app, "„B-X“ entfernt.");
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await app.button("Alle entfernen", list).click();
    await toast(
      app,
      "Eigene Studiengänge entfernt; es gelten wieder die des Katalogs.",
    );
    await expect(list).toHaveCount(0);
    await expect(app.button("Eigene Studiengänge entfernen…")).toHaveCount(0);
    expect(await storedJson(app, "tt.degrees.v1")).toEqual([]);
  });

  test("once the last is gone the focus stands on the row that loads new ones", async ({
    app,
    page,
  }) => {
    await openFiles(app, {
      raw: {
        "tt.degrees.v1": JSON.stringify([{ name: "B-X", data: DEGREE }]),
      },
    });
    await app.button("Eigene Studiengänge entfernen…").click();
    const list = page.getByRole("dialog", { name: "Eigene Studiengänge" });
    await app.button("B-X entfernen", list).click();
    await expect(list).toHaveCount(0);
    await expect(load(app)).toBeFocused();
  });
});

test.describe("a browser that refuses to store", () => {
  test("own files stay in this tab, which says so, and in its backup", async ({
    app,
    page,
  }) => {
    await openFiles(app);
    await catalogRead(app);
    await refuse(page, { write: ["*"] });
    await app.upload(
      app.button("Standorte laden…"),
      file("orte.json", LOCATIONS),
    );
    await toast(app, REFUSED);
    await expect(app.toasts.getByText("Standorte geladen.")).toHaveCount(0);
    await app.upload(
      app.button("Termine laden…"),
      file("termine.json", OWN_DATES),
    );
    for (const name of ["A", "B"]) {
      await app.upload(
        app.button(/^Studiengänge (laden|hinzufügen)/),
        file(`${name}.degree`, DEGREE),
      );
      await app.button("Laden", app.dialog.last()).click();
    }
    await expect(app.button(DATES_ROW)).toBeVisible();
    await expect(app.button(LOCATIONS_ROW)).toBeVisible();

    await section(app, "Sicherung");
    const backup = JSON.parse(
      (await app.download(app.button("Sicherung speichern"))).text,
    );
    expect(backup).toMatchObject({
      dates: OWN_DATES,
      sources: { datesManual: true },
      locations: LOCATIONS,
      degrees: [{ name: "A" }, { name: "B" }],
    });
    expect(await app.stored("tt.locations.v1")).toBeNull();
    expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
  });

  test("such a file stays when another tab stores something else, and goes when it stores the same", async ({
    app,
    page,
    context,
  }) => {
    await openFiles(app);
    await catalogRead(app);
    await refuse(page, { write: ["*"] });
    await app.upload(
      app.button("Standorte laden…"),
      file("orte.json", LOCATIONS),
    );
    await toast(app, REFUSED);

    const other = app.inTab(await context.newPage());
    await other.page.goto("/");
    await other.openSettings("Eigene Dateien");
    await other.upload(load(other), file("B-X.degree", DEGREE));
    await other.button("Laden", other.dialog.last()).click();
    await expect(app.button("Eigene Studiengänge entfernen…")).toBeVisible();
    await expect(app.button(LOCATIONS_ROW)).toBeVisible();

    const theirs = { locations: [{ code: "WE", name: "Wassertor" }] };
    await other.upload(
      other.button("Standorte laden…"),
      file("orte.json", theirs),
    );
    await toast(other, "Standorte geladen.");
    await section(app, "Sicherung");
    const backup = await app.download(app.button("Sicherung speichern"));
    expect(JSON.parse(backup.text).locations).toEqual(theirs);
  });

  test("own dates are stored with the note that they are, or not at all", async ({
    app,
    page,
  }) => {
    await openFiles(app);
    await catalogRead(app);
    await refuse(page, { write: ["tt.sources.v1"] });
    await app.upload(
      app.button("Termine laden…"),
      file("termine.json", OWN_DATES),
    );
    await toast(app, REFUSED);
    expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
    await expect(app.button(DATES_ROW)).toBeVisible();
  });
});

test("removing the own degree programs does not promise the catalog's while the catalog is ignored", async ({
  app,
}) => {
  await openFiles(app, {
    raw: {
      "tt.catalogmode.v1": '"ignore"',
      "tt.degrees.v1": JSON.stringify([{ name: "B-EI", data: DEGREE }]),
    },
  });
  await app.button("Eigene Studiengänge entfernen…").click();
  await app.button("Alle entfernen").click();
  const said = app.toasts.getByText(/Eigene Studiengänge entfernt/);
  await expect(said).toBeVisible();
  await expect(said).not.toContainText("gelten wieder die des Katalogs");
});
