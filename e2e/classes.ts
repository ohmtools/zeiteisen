import type { Locator } from "@playwright/test";

import { expect, type App } from "./app";
import type { Origin, Subject, Timetable } from "./data";
import { popup } from "./data-tools";
import { storedProfiles } from "./groups";

export const FROM_CATALOG: Origin = {
  kind: "catalog",
  path: "EI/BEI3.timetable",
};

export const REPEATS = {
  A: "Wöchentlich",
  G: "Gerade Kalenderwochen",
  U: "Ungerade Kalenderwochen",
  G1: "Alle 4 Wochen, G1-Wochen",
  G2: "Alle 4 Wochen, G2-Wochen",
  U1: "Alle 4 Wochen, U1-Wochen",
  U2: "Alle 4 Wochen, U2-Wochen",
  SH1: "Erste Semesterhälfte",
  SH2: "Zweite Semesterhälfte",
  I: "An einzelnen Terminen",
};

export const PROBLEMS = {
  name: "Gib den Namen des Fachs ein.",
  kinds: "Wähle mindestens eine Art.",
  group:
    "Schreib die Gruppe als Kategorie.Index, z. B. 2.1 (Kategorie bis 99, Index von 1 bis zur Kategorie), oder lass sie leer.",
  time: "Gib Beginn und Ende an, das Ende nach dem Beginn.",
  dates: "Füge mindestens einen Termin hinzu.",
  date: "Jeder Termin braucht einen Tag mit vollem Jahr, z. B. 2026.",
  quote: "Ein Apostroph ' darf nicht direkt vor , ] oder } stehen.",
  duplicate: "Dieser Stundenplan enthält genau dieses Fach schon.",
};

/** The form in which a class is written, and the questions around it */
export class Editor {
  readonly app: App;
  readonly form: Locator;
  /** Every date of a class on listed dates */
  readonly dates: Locator;

  constructor(app: App) {
    this.app = app;
    this.form = app.page.getByRole("dialog", {
      name: /^(Fach hinzufügen|Termin bearbeiten)$/,
    });
    this.dates = this.form.getByRole("listitem");
  }

  field(name: string, within: Locator = this.form) {
    return within.getByLabel(name, { exact: true });
  }

  /** Writes and goes on to the next field, which closes the suggestions */
  async write(name: string, text: string, within: Locator = this.form) {
    await this.field(name, within).fill(text);
    await this.field(name, within).press("Tab");
  }

  button(name: string | RegExp, within: Locator = this.form) {
    return this.app.button(name, within);
  }

  get save() {
    return this.button(/^(Hinzufügen|Speichern)$/);
  }

  press(name: string | RegExp) {
    return this.app.press(this.button(name));
  }

  /** A box that asks, on the phone a drawer */
  asks(name: string) {
    return popup(this.app, name);
  }

  async answer(question: string, answer: string) {
    await this.app.press(this.app.button(answer, this.asks(question)));
    await expect(this.asks(question)).toHaveCount(0);
  }

  async openAdd(timetable = 0) {
    await this.app.openPanel("Gruppen");
    await this.app.press(this.app.button("Fach hinzufügen").nth(timetable));
  }

  async add(timetable = 0) {
    await this.openAdd(timetable);
    await expect(this.form).toBeVisible();
  }

  /** A button in the details of a block */
  async inDetails(block: Locator, button: string) {
    await this.app.press(block);
    await this.app.press(this.app.button(button));
  }

  openEdit(block: Locator) {
    return this.inDetails(block, "Termin bearbeiten");
  }

  /** Opens the choice of a timetable for a copy */
  async copy(block: Locator) {
    await this.inDetails(block, "Termin kopieren");
    const choice = this.app.page.getByRole("dialog", {
      name: "Termin kopieren",
    });
    await expect(choice).toBeVisible();
    return choice;
  }

  async edit(block: Locator) {
    await this.openEdit(block);
    await expect(this.form).toBeVisible();
    // Until it stands
    await expect
      .poll(() => this.form.evaluate((form) => form.getAnimations().length))
      .toBe(0);
  }

  /** The entries of a list, however the device shows them */
  options(field: string) {
    const { page } = this.app;
    return page
      .getByRole("listbox", { name: field, exact: true })
      .getByRole("option")
      .or(
        page
          .getByRole("dialog", { name: field, exact: true })
          .getByRole("listitem"),
      );
  }

  async pick(field: string, value: string) {
    await this.app.press(this.field(field));
    const option = this.options(field).filter({
      hasText: new RegExp(`^${value}$`),
    });
    // Not where the field was pressed: two quick presses on one spot are a double press.
    const position = { x: 20, y: 10 };
    await (this.app.phone
      ? option.tap({ position })
      : option.click({ position }));
    await this.expectPicked(field, value);
    await expect(this.options(field)).toHaveCount(0);
  }

  async expectPicked(field: string, value: string) {
    // The old version has an arrow in its text
    await expect(this.field(field)).toHaveText(new RegExp(`^${value}▼?$`));
  }

  /** The suggestions under a field */
  get suggestions() {
    return this.app.page.getByRole("listbox").getByRole("option");
  }

  async expectProblem(field: Locator, text: string) {
    await expect(this.form.getByText(text, { exact: true })).toBeVisible();
    await expect(field).toHaveAccessibleDescription(text);
  }

  async expectClosed() {
    await expect(this.form).toHaveCount(0);
  }
}

/** The timetables of the first profile, as they are stored */
export const storedTimetables = async (app: App): Promise<Timetable[]> =>
  (await storedProfiles(app))[0].timetables;

export const storedClasses = async (
  app: App,
  timetable = 0,
): Promise<Subject[]> =>
  (await storedTimetables(app))[timetable].subjects.subjects;

export const isInSight = (target: Locator) =>
  target.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const at = document.elementFromPoint(left + width / 2, top + height / 2);
    return at !== null && (element.contains(at) || at.contains(element));
  });
