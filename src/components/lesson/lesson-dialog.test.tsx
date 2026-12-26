import { beforeEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import { lesson, profile, renderDialogs, timetable } from "./testing";

const form = page.getByRole("dialog", {
  name: /^(Fach hinzufügen|Termin bearbeiten)$/,
});
const field = (name: string) => form.getByLabelText(name, { exact: true });
const button = (name: string) =>
  form.getByRole("button", { name, exact: true });
const opener = page.getByRole("button", { name: "Öffnen" });

beforeEach(() => page.viewport(1000, 800));

async function open(given: Profile, entry?: { place: number; lesson: Lesson }) {
  const onStored = vi.fn();
  const app = renderDialogs(given, ({ open }) =>
    open.show({
      kind: "lesson",
      about: { profile: "Plan A", timetable: "Mine", entry, isChange: true },
      onStored,
    }),
  );
  await opener.click();
  await expect.element(form).toBeVisible();
  const stored = () => app.profiles.open().timetables[0].entries;
  return { app, stored, onStored };
}
const closed = () => expect.element(form).not.toBeInTheDocument();

it("a class is written and stored at the end", async () => {
  const { stored, onStored } = await open(
    profile([timetable("Mine", [lesson("MA3")])]),
  );
  await field("Fach").fill("PHY");
  await button("08:00-09:30").click();
  await button("Hinzufügen").click();
  await closed();
  expect(stored().at(-1)).toEqual({ lesson: lesson("PHY"), isOn: true });
  expect(onStored).not.toHaveBeenCalled();
  await expect.element(opener).toHaveFocus();
});

it("an edited class keeps its place, and its opener hears of it", async () => {
  const PHY = lesson("PHY");
  const given = profile([timetable("Mine", [lesson("MA3"), PHY])]);
  const { stored, onStored } = await open(given, { place: 1, lesson: PHY });
  await expect.element(button("Speichern")).toBeDisabled();
  await field("Fach").fill("CHE");
  await button("Speichern").click();
  await closed();
  expect(stored()[1].lesson.name).toBe("CHE");
  expect(onStored).toHaveBeenCalledWith({ timetable: "Mine", place: 1 });
});

it("a deleted class is told to its opener, too", async () => {
  const MA3 = lesson("MA3");
  const { stored, onStored } = await open(profile([timetable("Mine", [MA3])]), {
    place: 0,
    lesson: MA3,
  });
  await button("Termin löschen").click();
  await closed();
  expect(stored()).toEqual([]);
  expect(onStored).toHaveBeenCalledWith();
});

it("a refused press leads to the first field that is wrong", async () => {
  await open(profile([timetable("Mine", [])]));
  await field("Notiz").fill("a',b");
  const press = () => button("Hinzufügen").click();
  await press();
  await expect.element(field("Fach")).toHaveFocus();
  await expect
    .element(field("Fach"))
    .toHaveAccessibleDescription("Gib den Namen des Fachs ein.");
  await field("Fach").fill("X");
  await press();
  await expect.element(field("Beginn")).toHaveFocus();
  await expect
    .element(field("Ende"))
    .toHaveAccessibleDescription(
      "Gib Beginn und Ende an, das Ende nach dem Beginn.",
    );
  await button("08:00-09:30").click();
  await press();
  await expect.element(field("Notiz")).toHaveFocus();
});

it("a date that is half typed keeps what stands there", async () => {
  const SEM = lesson("SEM", {
    when: {
      rhythm: "I",
      dates: [
        { day: "2026-10-21", start: 480, end: 570, room: "", lecturer: "" },
      ],
    },
  });
  await open(profile([timetable("Mine", [SEM])]), { place: 0, lesson: SEM });
  const date = field("Datum");
  await date.click({ position: { x: 14, y: 18 } });
  await userEvent.keyboard("{Backspace}");
  await expect.element(date).toHaveValue("");
  await userEvent.keyboard("03");
  await expect.element(date).toHaveValue("2026-03-21");
});

it("the first date is the device's day", async () => {
  vi.setSystemTime(new Date(2026, 9, 21, 23, 30));
  await open(profile([timetable("Mine", [])]));
  await field("Wiederholung").click();
  await page.getByRole("option", { name: "An einzelnen Terminen" }).click();
  await button("Termin hinzufügen").click();
  await expect.element(field("Datum")).toHaveValue("2026-10-21");
  vi.useRealTimers();
});
