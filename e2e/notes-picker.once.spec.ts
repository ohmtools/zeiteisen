import type { Locator } from "@playwright/test";

import { expect, WITHOUT_MOTION } from "./app";
import { SUBJECTS } from "./data";
import { CLASS, plan, test, TWICE_A_DAY } from "./notes";
import { comeBackAt } from "./time";

test.use(WITHOUT_MOTION);

test("offers the classes that are on, in the order of the week, each with its next date", async ({
  app,
  notes,
}) => {
  await notes.open("", { profiles: [plan(SUBJECTS, [2])] });
  await notes.insert("Termin");
  await expect(notes.search).toHaveAttribute(
    "placeholder",
    "Fach, Art, Datum …",
  );
  const rows = notes.picker
    .getByRole("button", { pressed: false })
    .filter({ hasText: /\d\d:\d\d/ });
  await expect(rows).toHaveText([
    "MA3 SUMo 08:00Mo 26.10.",
    "MA3 Ue 2.1Di 10:00Di 27.10.",
    "PHY SUMi 09:00Mi 21.10.",
    "PHY Pr 2.1Do 10:00Do 22.10.",
    "PHY Pr 2.2Do 10:00Do 29.10.",
    "SEM SSonstige 08:00Sa 24.10.",
  ]);
  await expect(app.button(/^Weitere Termine von/, notes.picker)).toHaveCount(6);
  await expect(notes.picker).toContainText("Noch nichts gewählt");
  await expect(notes.insertIn(notes.picker)).toBeDisabled();
});

test("says what a search with a date means", async ({ notes }) => {
  await notes.open();
  await notes.insert("Termin");
  await notes.search.fill("5.11.");
  await expect(notes.picker).toContainText("1 Termin am Do 5.11.");
  await expect(notes.row("PHY Pr")).toHaveCount(1);
  await notes.search.fill("kw45");
  await expect(notes.picker).toContainText("Termine in KW 45");
  await notes.search.fill("ma3 übung 2.2");
  await expect(notes.row("MA3")).toHaveCount(1);
  await notes.search.fill("gibt es nicht");
  await expect(notes.picker).toContainText("Kein Termin gefunden");
});

test("“heute” is the day it is, also in a picker left open over night", async ({
  app,
  notes,
}) => {
  await notes.open();
  await notes.insert("Termin");
  await notes.search.fill("heute");
  await expect(notes.picker).toContainText("1 Termin am Mi 21.10.");
  await comeBackAt(app, "2026-10-22T08:00:00+02:00");
  await expect(notes.picker).toContainText("am Do 22.10.");
});

test("return inserts the first row with its next date", async ({ notes }) => {
  await notes.open();
  await notes.write("Blatt ");
  await notes.insert("Termin");
  await notes.search.fill("ma3 ue");
  await notes.search.press("Enter");
  await expect(notes.picker).toHaveCount(0);
  await expect(notes.text).toBeFocused();
  await notes.expectStored(`Blatt ${CLASS} `);
});

test("several picks go in one after the other, in the order of the list", async ({
  app,
  notes,
}) => {
  await notes.open();
  await notes.insert("Termin");
  await app.press(notes.row("PHY SU"));
  await app.press(notes.row("MA3 Ue").first());
  await expect(notes.picker).toContainText("2 Termine gewählt");
  await app.press(notes.insertIn(notes.picker));
  await notes.expectStored(`${CLASS} @[2026-10-21 09:00 PHY SU] `);
});

test("a pick can be taken back, and a new search keeps the others", async ({
  app,
  notes,
}) => {
  await notes.open();
  await notes.insert("Termin");
  await app.press(notes.row("PHY SU"));
  await expect(notes.row("PHY SU")).toHaveAttribute("aria-pressed", "true");
  await notes.search.fill("sem");
  await app.press(notes.row("SEM"));
  await notes.search.fill("phy su");
  await app.press(notes.row("PHY SU"));
  await expect(notes.picker).toContainText("1 Termin gewählt");
  await notes.search.press("Enter");
  await notes.expectStored("@[2026-10-24 08:00 SEM S] ");
});

test.describe("the dates of a class", () => {
  test("lie by month and tell the next, the past and those in the notes", async ({
    app,
    notes,
  }) => {
    await notes.open(`${CLASS}\n`);
    await notes.write();
    await notes.insert("Termin");
    await notes.search.fill("ma3 2.1");
    await app.press(notes.dates(0));
    await expect(notes.picker).toContainText("Di 10:00 · 15 Termine");
    await expect(notes.picker).toContainText("Okt");
    await expect(notes.picker).toContainText("Jan");
    await expect(
      notes.picker.getByRole("button", { name: /^Di 6\.10\./ }),
    ).toHaveAccessibleName("Di 6.10. 10:00, vergangen");
    await expect(
      notes.picker.getByRole("button", { name: /^Di 27\.10\./ }),
    ).toHaveAccessibleName(
      "Di 27.10. 10:00, nächster Termin, Schon in den Notizen",
    );
    // The day without lectures
    await expect(
      notes.picker.getByRole("button", { name: /^Di 3\.11\./ }),
    ).toHaveCount(0);
  });

  test("all of them become one link to every date", async ({ app, notes }) => {
    await notes.open();
    await notes.insert("Termin");
    await notes.search.fill("ma3 2.1");
    await app.press(notes.dates(0));
    await app.press(app.button("Alle wählen", notes.picker));
    await app.press(notes.insertIn(notes.picker));
    await notes.expectStored("@[MA3 Ue 2.1] ");
  });

  test("one becomes a link to it; the way back keeps the search and the pick", async ({
    app,
    notes,
  }) => {
    await notes.open();
    await notes.insert("Termin");
    await notes.search.fill("ma3 2.1");
    await app.press(notes.dates(0));
    await app.press(notes.picker.getByRole("button", { name: /^Di 10\.11\./ }));
    await app.press(app.button("Zurück", notes.picker));
    await expect(notes.search).toHaveValue("ma3 2.1");
    await expect(notes.picker).toContainText("1 Termin gewählt");
    await app.press(notes.insertIn(notes.picker));
    await notes.expectStored("@[2026-11-10 10:00 MA3 Ue 2.1] ");
  });

  test("say their time where a day has several", async ({ app, notes }) => {
    await notes.open("", { profiles: [plan(TWICE_A_DAY)] });
    await notes.insert("Termin");
    await app.press(notes.dates(0));
    await expect(
      notes.picker.getByRole("button", { name: /^Mo 26\.10\. 08:00/ }),
    ).toBeVisible();
    await expect(
      notes.picker.getByRole("button", { name: /^Mo 26\.10\. 10:00/ }),
    ).toBeVisible();
  });
});

test("without any class it says so", async ({ notes }) => {
  await notes.open("", { profiles: [plan([])] });
  await notes.insert("Termin");
  await expect(notes.picker).toContainText(
    "Im Stundenplan sind noch keine Termine.",
  );
});

test.describe("with the colours of a contrast theme", () => {
  test.use({
    contextOptions: {
      ...WITHOUT_MOTION.contextOptions,
      forcedColors: "active",
    },
  });

  test("the next date of a class has a frame of its own", async ({
    app,
    notes,
  }) => {
    await notes.open();
    await notes.insert("Termin");
    await notes.dates(0).click();
    const next = app.button(/nächster Termin/, notes.picker);
    await expect(next).toHaveCSS("outline-style", "solid");
    await expect(app.button(/^Mo 2\.11\./, notes.picker)).toHaveCSS(
      "outline-style",
      "none",
    );
    await next.click();
    await expect(next).toHaveAttribute("aria-pressed", "true");
    await expect(next).toHaveCSS("outline-style", "solid");
  });
});

test("a screen reader and voice control tell the buttons for more dates apart", async ({
  notes,
}) => {
  await notes.open();
  await notes.insert("Termin");
  const list = await notes.picker.getByRole("list").ariaSnapshot();
  const more = list.match(/button "[^"]*Weitere Termine[^"]*"/g) ?? [];
  expect(more).toHaveLength(7);
  expect(new Set(more).size).toBe(7);
});

test.describe("on a tablet", () => {
  test.use({
    viewport: { width: 834, height: 1194 },
    hasTouch: true,
    isMobile: true,
  });

  test("what a finger hits in the popups of the notes is as high as on a phone", async ({
    app,
    notes,
  }) => {
    await notes.open();
    const expectHigh = async (one: Locator, name: string) =>
      expect
        .soft((await one.boundingBox())!.height, name)
        .toBeGreaterThanOrEqual(44);
    await notes.insert("Termin");
    await expect(notes.picker).toBeVisible();
    await expectHigh(notes.insertIn(notes.picker), "insert the classes");
    await expectHigh(notes.dates(0), "more dates");
    await app.press(notes.dates(0));
    const back = app.button("Zurück", notes.picker);
    await expect(back).toBeVisible();
    await expectHigh(back, "back");
    const all = app.button("Alle wählen", notes.picker);
    await expectHigh(all, "pick all");
    const date = notes.picker.getByRole("button", { name: /^\w\w \d+\.\d+\./ });
    await expectHigh(date.first(), "a date");
    await app.page.keyboard.press("Escape");
    await expect(notes.picker).toBeHidden();
    await notes.insert("Link");
    await expectHigh(notes.insertIn(notes.link), "insert the link");
  });
});

test("the choice of a class says that a date can be typed, too", async ({
  notes,
}) => {
  await notes.open();
  await notes.app.press(notes.app.button("Termin", notes.bar));
  await expect(
    notes.picker.getByText("Datum dazutippen, z. B. „ma3 9.11“"),
  ).toBeVisible();
});
