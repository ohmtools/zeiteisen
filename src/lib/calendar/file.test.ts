import { afterEach, describe, expect, it, vi } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { profileIn } from "~/lib/model/stored.testing";
import { inEveryZone, say, timetablesOf } from "~/lib/time/testing";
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

/** One class each Monday, but for what the test says */
const profileWith = (lesson: object = {}, name = "Plan A") =>
  profileIn({
    name,
    timetables: [
      {
        name: "BEI3",
        origin: { kind: "local" },
        subjects: {
          subjects: [
            {
              name: "MA3",
              kind: ["SU"],
              repeat: {
                type: "A",
                day: "monday",
                startTime: { hour: 8, minute: 0 },
                endTime: { hour: 9, minute: 30 },
              },
              ...lesson,
            },
          ],
          extra: [{ enabled: true }],
        },
      },
    ],
  });
const OCTOBER = { from: "2026-10-01", to: "2026-10-31" };

const textOf = async (profile: Profile, period: Period = OCTOBER) =>
  (await calendarFile(profile, null, period, say.de))!.text;

afterEach(() => void vi.useRealTimers());

inEveryZone(() => {
  it.each(cases)("$name", async ({ name, given, expected }) => {
    const { semester } = given;
    const profile = {
      name: given.profile,
      isLocked: false,
      timetables: timetablesOf(given.timetables),
    };
    const period = given.span ?? periodOf(semester!, profile.timetables);
    expect(period).toEqual(expected.span);
    expect(undatedIn(profile.timetables)).toEqual(expected.undated);

    const file = await calendarFile(profile, semester, period, say.de);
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
      const profile = {
        name: given.profile,
        isLocked: false,
        timetables: timetablesOf(given.timetables),
      };
      const file = await calendarFile(
        profile,
        given.semester,
        expected.span,
        say.en,
      );
      expect(eventsOf(file!.text).map((event) => event.description)).toEqual(
        expected.descriptionsInEnglish,
      );
    },
  );

  it.each(rhythms)("$name", ({ given, expected }) => {
    const { semester, repeat, from, to } = given;
    const entries = entriesOf(
      profileWith({ repeat }),
      semester,
      { from, to },
      say.de,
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
    const text = await textOf(profileWith());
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
      const text = await textOf(profileWith({ name }, name));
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
  const [timetable] = profileWith().timetables;
  const profile = {
    ...profileWith(),
    timetables: [
      { ...timetable, entries: Array(3).fill(timetable.entries[0]) },
      timetable,
    ],
  };
  const uids = async () =>
    eventsOf(await textOf(profile)).map(({ uid }) => uid);
  const names = await uids();
  expect(names).toHaveLength(16);
  expect(new Set(names).size).toBe(16);
  expect(await uids()).toEqual(names);
});

it("lets the page answer while it writes a lot", async () => {
  const [timetable] = profileWith().timetables;
  const profile = {
    ...profileWith(),
    timetables: [
      { ...timetable, entries: Array(100).fill(timetable.entries[0]) },
    ],
  };
  let answers = 0;
  const pressing = setInterval(() => answers++);
  const file = await calendarFile(
    profile,
    null,
    { from: "2026-01-01", to: "2030-12-31" },
    say.de,
  );
  clearInterval(pressing);
  // 261 Mondays
  expect(file!.count).toBe(26_100);
  expect(answers).toBeGreaterThan(1);
});

it("comes to an end with the last days there are", async () => {
  const period = { from: "9999-12-01", to: "9999-12-31" };
  expect(eventsOf(await textOf(profileWith(), period))).toHaveLength(4);
});

it("names at most five classes that are not in the file", () => {
  const titles = ["A (SU)", "B (SU)", "C (SU)", "D (SU)", "E (SU)"];
  expect(undatedText(titles, say.de)).toBe(titles.join(", "));
  expect(undatedText([...titles, "F (SU)", "G (SU)"], say.de)).toBe(
    `${titles.join(", ")}, … 2 weitere`,
  );
  expect(undatedText([...titles, "F (SU)"], say.en)).toBe(
    `${titles.join(", ")}, … 1 more`,
  );
});
