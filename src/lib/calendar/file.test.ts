import { afterEach, describe, expect, it, vi } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import {
  lesson,
  profile,
  timetable,
  timetablesIn,
  whenIn,
} from "~/lib/model/testing";
import { sayTime } from "~/lib/testing";
import { inEveryZone, minutesOf } from "~/lib/time/testing";
import { entriesOf, undatedIn, undatedText } from "./entries";
import { calendarFile } from "./file";
import { type Period, periodOf } from "./period";

type Event = Partial<
  Record<
    "uid" | "summary" | "dtstart" | "dtend" | "description" | "location",
    string
  >
>;

const { cases } = reference<
  {
    profile: string;
    timetables: unknown[];
    semester: Semester | null;
    span?: Period;
  },
  {
    span: Period;
    file: { name: string; events: Event[] } | null;
    undated: string[];
    descriptionsInEnglish?: string[];
  }
>("time-calendar");

// The model orders dates when it reads them, this case has them as its file does.
const UNORDERED = "dates with times of their own";
const byStart = (one: Event, other: Event) =>
  one.dtstart!.localeCompare(other.dtstart!);

const rhythms = reference<
  { repeat: unknown; semester: Semester | null; from: Day; to: Day },
  Day[]
>("time-rhythms").cases;

const unescaped = (text: string) =>
  text.replace(/\\(.)/g, (_, sign: string) => (sign === "n" ? "\n" : sign));

/** As a calendar reads it, without the time at which it was written */
function eventsOf(text: string): Event[] {
  const events: Event[] = [];
  for (const line of text.replace(/\r\n[ \t]/g, "").split("\r\n")) {
    const [, name = "", value = ""] = /^([A-Z-]+):(.*)$/s.exec(line) ?? [];
    if (line === "BEGIN:VEVENT") events.push({});
    else if (events.length && !["", "END", "DTSTAMP"].includes(name))
      events.at(-1)![name.toLowerCase() as keyof Event] = unescaped(value);
  }
  return events;
}

const planWith = (one = lesson("MA3"), name = "Plan A") =>
  profile(name, [timetable("BEI3", [one])]);
const OCTOBER = { from: "2026-10-01", to: "2026-10-31" };

const textOf = async (profile: Profile, period: Period = OCTOBER) =>
  (await calendarFile(profile, null, period, sayTime.de))!.text;

afterEach(() => void vi.useRealTimers());

inEveryZone(() => {
  it.each(cases)("$name", async ({ name, given, expected }) => {
    const { semester } = given;
    const plan = profile(given.profile, timetablesIn(given.timetables));
    const period = given.span ?? periodOf(semester!, plan.timetables);
    expect(period).toEqual(expected.span);
    expect(undatedIn(plan.timetables)).toEqual(expected.undated);

    const file = await calendarFile(plan, semester, period, sayTime.de);
    if (!expected.file) return void expect(file).toBeNull();
    const { events } = expected.file;
    expect(file).toMatchObject({
      name: expected.file.name,
      count: events.length,
    });
    const written = eventsOf(file!.text);
    if (name === UNORDERED)
      [written, events].forEach((all) => all.sort(byStart));
    expect(written).toEqual(events);
  });

  it.each(cases.filter(({ expected }) => expected.descriptionsInEnglish))(
    "$name, in English",
    async ({ given, expected }) => {
      const plan = profile(given.profile, timetablesIn(given.timetables));
      const file = await calendarFile(
        plan,
        given.semester,
        expected.span,
        sayTime.en,
      );
      expect(eventsOf(file!.text).map((event) => event.description)).toEqual(
        expected.descriptionsInEnglish,
      );
    },
  );

  it.each(rhythms)("$name", ({ given, expected }) => {
    const { semester, repeat, from, to } = given;
    const entries = entriesOf(
      planWith(lesson("MA3", { when: whenIn(repeat) })),
      semester,
      { from, to },
      sayTime.de,
    );
    expect(
      Array.from(entries, ({ start }) =>
        start.toZonedDateTimeISO("Europe/Berlin").toPlainDate().toString(),
      ),
    ).toEqual(expected);
  });
});

describe("the text of the file", () => {
  it("has a head and ends every line as the standard asks", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-21T10:00:30.500+02:00") });
    const text = await textOf(planWith());
    expect(text.split("\r\n").slice(0, 12)).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "CALSCALE:GREGORIAN",
      "PRODID:zeiteisen/ics",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:Plan A",
      "X-PUBLISHED-TTL:PT1H",
      "BEGIN:VEVENT",
      expect.stringMatching(/^UID:[\w-]{8}@zeiteisen$/),
      "SUMMARY:MA3 (SU) · BEI3",
      "DTSTAMP:20261021T080030Z",
      "DTSTART:20261005T060000Z",
    ]);
    expect(text).toMatch(/\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n$/);
    expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });

  it.each(["Ä", "🎓", "a", "a,", "Ä; 🎓"])(
    "has lines of at most 75 bytes: %s",
    async (sign) => {
      const name = `x${sign.repeat(90)}`;
      const text = await textOf(planWith(lesson(name), name));
      const lines = text.split("\r\n");
      const longest = Math.max(...lines.map((line) => Buffer.byteLength(line)));
      expect(longest).toBeLessThanOrEqual(75);
      expect(longest).toBeGreaterThan(71);
      // No sign is cut in two.
      expect(lines.join("\n")).not.toMatch(/\p{Surrogate}/u);
      expect(eventsOf(text)[0].summary).toBe(`${name} (SU) · BEI3`);
    },
  );
});

it("names the entries alike in every export and differently within one", async () => {
  const MA3 = lesson("MA3");
  const plan = profile("Plan A", [
    timetable("BEI3", [MA3, MA3, MA3]),
    timetable("BEI3", [MA3]),
  ]);
  const uids = async () => eventsOf(await textOf(plan)).map(({ uid }) => uid);
  const names = await uids();
  expect(names).toHaveLength(16);
  expect(new Set(names).size).toBe(16);
  expect(await uids()).toEqual(names);
});

it("lets the page answer while it writes a lot", async () => {
  const lessons = Array.from({ length: 100 }, () => lesson("MA3"));
  let answers = 0;
  const pressing = setInterval(() => answers++);
  const file = await calendarFile(
    profile("Plan A", [timetable("BEI3", lessons)]),
    null,
    { from: "2026-01-01", to: "2030-12-31" },
    sayTime.de,
  );
  clearInterval(pressing);
  // 261 Mondays
  expect(file!.count).toBe(26_100);
  expect(answers).toBeGreaterThan(1);
});

it("comes to an end with the last days there are", async () => {
  const period = { from: "9999-12-01", to: "9999-12-31" };
  expect(eventsOf(await textOf(planWith(), period))).toHaveLength(4);
});

it.each(["02:00-03:00", "02:30-03:00", "02:45-03:15"])(
  "ends after it starts in the hour that summer time leaves out: %s",
  async (times) => {
    const [start, end] = times.split("-").map(minutesOf);
    const night = lesson("MA3", { times, days: ["2027-03-28"] });
    const period = { from: "2027-03-28", to: "2027-03-28" };
    const [entry] = eventsOf(await textOf(planWith(night), period));
    const [from, to] = [entry.dtstart!, entry.dtend!].map((text) =>
      minutesOf(text.replace(/.*T(\d\d)(\d\d).*/, "$1:$2")),
    );
    expect(to - from).toBe(end - start);
  },
);

it("names a class without a day once, however its umlauts are stored", () => {
  const names = ["Übung", "Übung".normalize("NFD")];
  const lessons = names.map((name) => lesson(name, { column: "other" }));
  expect(undatedIn([timetable("BEI3", lessons)])).toEqual(["Übung (SU)"]);
});

it("names at most five classes that are not in the file", () => {
  const titles = ["A (SU)", "B (SU)", "C (SU)", "D (SU)", "E (SU)"];
  expect(undatedText(titles, sayTime.de)).toBe(titles.join(", "));
  expect(undatedText([...titles, "F (SU)", "G (SU)"], sayTime.de)).toBe(
    `${titles.join(", ")}, … 2 weitere`,
  );
  expect(undatedText([...titles, "F (SU)"], sayTime.en)).toBe(
    `${titles.join(", ")}, … 1 more`,
  );
});
