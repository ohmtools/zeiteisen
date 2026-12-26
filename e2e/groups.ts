import { expect, type Locator } from "@playwright/test";

import type { App } from "./app";
import {
  subject,
  timetable,
  weekly,
  type Profile,
  type Subject,
  type Timetable,
} from "./data";

const at = (day: string, start: string, location?: string, type = "A") => {
  const hour = Number(start.split(":")[0]);
  const end = `${String(hour + 1).padStart(2, "0")}:30`;
  return { repeat: weekly(day, type, `${start}–${end}`, location) };
};

/** Categories 2 and 3; group 2.1 holds two classes of TM and one of CAD */
export const BME1_CLASSES: Subject[] = [
  subject("TM", at("monday", "08:00", "KA.1")),
  subject("TM", {
    kind: ["Ue"],
    group: "2.1",
    ...at("tuesday", "08:00", "KA.2"),
  }),
  subject("TM", {
    kind: ["Ue"],
    group: "2.1",
    ...at("friday", "08:00", "KA.3"),
  }),
  subject("TM", {
    kind: ["Ue"],
    group: "2.2",
    ...at("tuesday", "10:00", "KA.4"),
  }),
  subject("CAD", { kind: ["Pr"], group: "2.1", ...at("monday", "10:00") }),
  subject("CAD", { kind: ["Pr"], group: "2.2", ...at("monday", "12:00") }),
  subject("WT", { kind: ["Pr"], group: "3.1", ...at("thursday", "08:00") }),
  subject("WT", { kind: ["Pr"], group: "3.2", ...at("thursday", "10:00") }),
  subject("WT", { kind: ["Pr"], group: "3.3", ...at("thursday", "12:00") }),
];

/** 2.1 and 3.1 picked, nothing to warn about */
export const PICKED = [0, 1, 2, 4, 6];

export const bme1 = (
  on: number[] = PICKED,
  { name = "BME1", ...more }: Partial<Pick<Timetable, "name" | "origin">> = {},
) =>
  timetable(name, BME1_CLASSES, {
    off: BME1_CLASSES.flatMap((_, i) => (on.includes(i) ? [] : [i])),
    ...more,
  });

export const storedProfiles = async (app: App): Promise<Profile[]> =>
  JSON.parse((await app.stored("tt.profiles.v1")) ?? "[]");

/** The classes that are on in the storage, by position in the file */
export const expectOn = (app: App, on: number[], name = "BME1") =>
  expect
    .poll(async () => {
      const all = (await storedProfiles(app)).flatMap((one) => one.timetables);
      const held = all.find((one) => one.name === name);
      return held?.subjects.extra.flatMap((one, i) => (one.enabled ? [i] : []));
    })
    .toEqual(on);

export const expectNames = (app: App, names: string[]) =>
  expect
    .poll(async () => (await storedProfiles(app)).map((one) => one.name))
    .toEqual(names);

export const expectActive = (app: App, name: string) =>
  expect
    .poll(async () => JSON.parse((await app.stored("tt.active.v1")) ?? "null"))
    .toBe(name);

export const state = (cell: Locator, pressed: "true" | "false" | "mixed") =>
  expect(cell).toHaveAttribute("aria-pressed", pressed);

/** A subject's row in the view of a category: "TM Ue", with the groups that are on behind it */
export const fold = (app: App, name: string) =>
  app.page.getByRole("button", {
    name: new RegExp(`^${name}( \\d+\\.\\d+)*$`),
  });

export async function openCategory(app: App, category: number | null) {
  await app.press(
    app.button(
      category === null
        ? "Termine ohne Gruppe öffnen"
        : `Kategorie ${category} öffnen`,
    ),
  );
  await expect(
    app.page.getByRole("heading", {
      name: category === null ? "Termine ohne Gruppe" : `Kategorie ${category}`,
    }),
  ).toBeVisible();
}

export async function openProfiles(app: App, active: string) {
  await app.press(app.button(`${active}: Profil wechseln und exportieren`));
  await expect(app.button("Neues Profil", app.dialog)).toBeVisible();
}

export const nameField = (app: App) =>
  app.dialog.getByRole("textbox", { name: "Name", exact: true });

export const undo = (app: App) =>
  app.press(app.button("Rückgängig", app.toasts).first());

/** Named after its title: the panel or the view of a category in it */
export const panel = (app: App) => {
  const name = /^(Gruppen|Termine ohne Gruppe|Kategorie \d+)$/;
  // A sheet is a dialog
  return app.page
    .getByRole("region", { name })
    .or(app.page.getByRole("dialog", { name }));
};

/** Whether the focus is on something in there, or on it */
export const hasFocusIn = (place: Locator) =>
  place.evaluate((one) => one.contains(document.activeElement));

export const expectFocusIn = (within: Locator) =>
  expect.poll(() => hasFocusIn(within)).toBe(true);
