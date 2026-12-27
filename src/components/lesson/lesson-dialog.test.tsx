import { cleanup } from "@solidjs/testing-library";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";

import { frames } from "~/components/testing";
// Fetched before the first test, not within its time
import "~/components/ui/calendar";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { pressTwice, renderDialogs, seenBy } from "./testing";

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
    profile("Plan A", [timetable("Mine", [lesson("MA3")])]),
  );
  await field("Fach").fill("PHY");
  await button("08:00-09:30").click();
  await button("Hinzufügen").click();
  await closed();
  expect(stored().at(-1)).toEqual({ lesson: lesson("PHY"), isOn: true });
  expect(onStored).not.toHaveBeenCalled();
  await expect.element(opener).toHaveFocus();
});

it("with letters of 32 px on a phone start and end stand one below the other", async () => {
  await page.viewport(360, 740);
  const { style } = document.documentElement;
  style.fontSize = "32px";
  onTestFinished(() => void style.removeProperty("font-size"));
  await open(profile("Plan A", [timetable("Mine", [])]));
  const boxOf = (name: string) => field(name).element().getBoundingClientRect();
  expect(boxOf("Ende").top).toBeGreaterThan(boxOf("Beginn").bottom);
});

it("an edited class keeps its place, and its opener hears of it", async () => {
  const PHY = lesson("PHY");
  const given = profile("Plan A", [timetable("Mine", [lesson("MA3"), PHY])]);
  const { stored, onStored } = await open(given, { place: 1, lesson: PHY });
  await expect.element(button("Speichern")).toBeDisabled();
  await field("Fach").fill("CHE");
  await button("Speichern").click();
  await closed();
  expect(stored()[1].lesson.name).toBe("CHE");
  expect(onStored).toHaveBeenCalledWith({ timetable: "Mine", place: 1 });
});

it("a file's texts of several lines stay as they are while something else is edited", async () => {
  const MA3 = lesson("MA3", {
    note: "Zeile eins\nZeile zwei",
    room: "KA\n1",
    lecturer: "Prof.\nGauß",
  });
  const given = profile("Plan A", [timetable("Mine", [MA3])]);
  const { stored } = await open(given, { place: 0, lesson: MA3 });
  await expect.element(field("Notiz")).toHaveValue("Zeile eins Zeile zwei");
  await expect.element(field("Lehrperson")).toHaveValue("Prof. Gauß");
  await expect.element(button("Speichern")).toBeDisabled();
  await field("Raum").fill("KA.2");
  await button("Speichern").click();
  await closed();
  expect(stored()[0].lesson).toEqual({
    ...MA3,
    when: { ...MA3.when, room: "KA.2" },
  });
});

it("a deleted class is told to its opener, too", async () => {
  const MA3 = lesson("MA3");
  const { stored, onStored } = await open(
    profile("Plan A", [timetable("Mine", [MA3])]),
    {
      place: 0,
      lesson: MA3,
    },
  );
  await button("Termin löschen").click();
  await closed();
  expect(stored()).toEqual([]);
  expect(onStored).toHaveBeenCalledWith();
});

it("a refused press leads to the first field that is wrong", async () => {
  await open(profile("Plan A", [timetable("Mine", [])]));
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
  await open(profile("Plan A", [timetable("Mine", [SEM])]), {
    place: 0,
    lesson: SEM,
  });
  const date = field("Datum");
  await date.click({ position: { x: 14, y: 18 } });
  await userEvent.keyboard("{Backspace}");
  await expect.element(date).toHaveValue("");
  await userEvent.keyboard("03");
  await expect.element(date).toHaveValue("2026-03-21");
});

it("the first date is the device's day", async () => {
  vi.setSystemTime(new Date(2026, 9, 21, 23, 30));
  await open(profile("Plan A", [timetable("Mine", [])]));
  await field("Wiederholung").click();
  await page.getByRole("option", { name: "An einzelnen Terminen" }).click();
  await button("Termin hinzufügen").click();
  await expect.element(field("Datum")).toHaveValue("2026-10-21");
  vi.useRealTimers();
});

/** UI SDK warns a second later about a press that nobody answered. */
async function pressAndWait(pressed: Locator) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await pressed.click();
  vi.advanceTimersByTime(1000);
  vi.useRealTimers();
}

describe.each([
  [1000, 800],
  [360, 700],
])("the dates at %i × %i", (width, height) => {
  const SEM = lesson("SEM", { days: ["2026-10-07", "2026-10-14"] });
  const root = document.documentElement;
  beforeEach(async () => {
    await page.viewport(width, height);
    await open(profile("Plan A", [timetable("Mine", [SEM])]), {
      place: 0,
      lesson: SEM,
    });
  });
  afterEach(() => root.style.removeProperty("font-size"));
  const topOf = (one: Locator) => one.element().getBoundingClientRect().top;
  /** Pressed in the middle of what is in sight, it is still there afterwards. */
  async function staysInPlace(pressed: Locator, rows: number) {
    pressed.element().scrollIntoView({ block: "center" });
    await frames();
    for (const opening of document.getAnimations()) opening.finish();
    const before = topOf(pressed);
    await pressAndWait(pressed);
    await expect.element(form.getByRole("listitem")).toHaveLength(rows);
    await frames();
    expect(Math.abs(topOf(pressed) - before)).toBeLessThan(2);
  }

  it("a press that adds or takes away one leaves the button and the calendar where they are", async () => {
    await staysInPlace(button("Eine Woche später"), 3);
    await button("Im Kalender wählen").click();
    const day = form.getByRole("gridcell", {
      name: "Freitag, 30. Oktober 2026",
    });
    await expect.element(day).toBeVisible();
    await staysInPlace(day, 4);
    await staysInPlace(day, 3);
  });

  it("the calendar is no wider than the form with text of twice the size", async () => {
    root.style.fontSize = "32px";
    await button("Im Kalender wählen").click();
    const calendar = form.getByRole("grid");
    await expect.element(calendar).toBeVisible();
    const scroller = calendar.element().closest("[data-popup-scroller]")!;
    expect(scroller.scrollWidth).toBe(scroller.clientWidth);
    const heights = [...calendar.element().querySelectorAll("tbody tr")].map(
      (week) => Math.round(week.getBoundingClientRect().height),
    );
    expect(new Set(heights).size).toBe(1);
  });
});

it("in a window at 400 % (320 × 256) there is room for a field between title and buttons", async () => {
  await page.viewport(320, 256);
  await open(profile("Plan A", [timetable("Mine", [lesson("MA3")])]), {
    place: 0,
    lesson: lesson("MA3"),
  });
  await expect.element(button("Speichern")).toBeInTheDocument();
  const fields = field("Fach").element().closest("form")!;
  expect(fields.clientHeight).toBeGreaterThanOrEqual(
    field("Fach").element().clientHeight,
  );
});

const TWINS = [lesson("MA3"), lesson("MA3")];

it("a second press while the form closes adds and deletes nothing more", async () => {
  const added = await open(profile("Plan A", [timetable("Mine", [])]));
  await field("Fach").fill("PHY");
  await button("08:00-09:30").click();
  pressTwice(button("Hinzufügen"));
  await closed();
  expect(added.stored()).toHaveLength(1);
  cleanup();

  const deleted = await open(profile("Plan A", [timetable("Mine", TWINS)]), {
    place: 0,
    lesson: TWINS[0],
  });
  pressTwice(button("Termin löschen"));
  await closed();
  expect(deleted.stored()).toHaveLength(1);
});

it("while it closes, what was just added is not called there already", async () => {
  await open(profile("Plan A", [timetable("Mine", [])]));
  await field("Fach").fill("PHY");
  await button("08:00-09:30").click();
  const alerts = seenBy(
    () => document.querySelector("[role=dialog] [role=alert]")?.textContent,
  );
  await button("Hinzufügen").click();
  await closed();
  expect(alerts.stop()).toEqual([undefined]);
});

it("the end follows a start that is typed through other times", async () => {
  await open(profile("Plan A", [timetable("Mine", [])]));
  for (const time of ["09:45", "08:45", "08:00"])
    await field("Beginn").fill(time);
  await expect.element(field("Ende")).toHaveValue("09:30");
});

it("a second press on a usual time leaves it as it is", async () => {
  await open(profile("Plan A", [timetable("Mine", [])]));
  const usual = button("08:00-09:30");
  await usual.click();
  await expect.element(usual).toHaveAttribute("aria-pressed", "true");
  await pressAndWait(usual);
  await expect.element(usual).toHaveAttribute("aria-pressed", "true");
  await expect.element(field("Ende")).toHaveValue("09:30");
});

describe("a timetable from the catalog", () => {
  const MA3 = lesson("MA3");
  const given = profile("Plan A", [
    timetable("Mine", [MA3], {
      origin: { kind: "catalog", path: "EI/BEI3.timetable" },
    }),
  ]);
  const asked = (about: object) =>
    renderDialogs(given, ({ open }) =>
      open.show({
        kind: "lesson",
        about: {
          profile: "Plan A",
          timetable: "Mine",
          isChange: true,
          ...about,
        },
      }),
    );

  it("gets one empty timetable beside it, however often that is pressed", async () => {
    const app = asked({});
    await opener.click();
    const make = page.getByRole("button", {
      name: "Leeren Stundenplan anlegen",
    });
    await expect.element(make).toBeVisible();
    pressTwice(make);
    await expect.element(form).toBeVisible();
    expect(app.profiles.open().timetables.map(({ name }) => name)).toEqual([
      "Mine",
      "Neuer Stundenplan",
    ]);
  });

  it("gets one copy, however often that is pressed", async () => {
    const app = renderDialogs(given, ({ open }) =>
      open.show({
        kind: "copy",
        about: {
          profile: "Plan A",
          timetable: "Mine",
          entry: { place: 0, lesson: MA3 },
          isChange: true,
        },
      }),
    );
    await opener.click();
    await page.getByRole("button", { name: /^Mine/ }).click();
    const copy = page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Kopieren" });
    await expect.element(copy).toBeVisible();
    pressTwice(copy);
    await expect.element(copy).not.toBeInTheDocument();
    const { timetables } = app.profiles.open();
    expect(timetables.map(({ entries }) => entries.length)).toEqual([2]);
  });

  it("keeps its name in the question while that closes", async () => {
    asked({ entry: { place: 0, lesson: MA3 } });
    await opener.click();
    const question = page.getByRole("alertdialog");
    await expect.element(question).toBeVisible();
    const names = seenBy(
      () => document.querySelector("[role=alertdialog] h2")?.textContent,
    );
    await question.getByRole("button", { name: "Abbrechen" }).click();
    await expect.element(question).not.toBeInTheDocument();
    expect(names.stop().filter(Boolean)).toEqual(["Mine bearbeiten?"]);
  });
});
