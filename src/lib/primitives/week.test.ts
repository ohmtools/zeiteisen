import { afterEach, describe, expect, test, vi } from "vitest";
import type { GlobalEvent, SemesterDates } from "./meta";
import { lectureRange, occurrencesOf, wallClockInstant } from "./occurrence";
import { dated, subject, weekly } from "./fixtures.test-util";
import { Day, type WeeklyRepeatType } from "./subject";
import {
  compareMeetings,
  cycleCode,
  eventsForWeek,
  generalColumn,
  isoDay,
  isoWeek,
  meetingsInWeek,
  meetingsOf,
  repeatMatches,
  semesterBegin,
  semesterWeek,
} from "./week";

const day = (iso: string) => new Date(`${iso}T00:00:00`);

const dates = (patch: Partial<SemesterDates> = {}): SemesterDates => ({
  year: 2025,
  lectureStart: "2025-10-01",
  lectureEnd: "2026-01-23",
  events: [],
  ...patch,
});

describe("semesterBegin", () => {
  test("the last begin on or before the week's Sunday", () => {
    expect(semesterBegin(day("2026-02-09"))).toEqual(day("2025-10-01"));
    expect(semesterBegin(day("2026-09-21"))).toEqual(day("2026-03-15"));
  });

  test("a week containing a begin already belongs to the new semester", () => {
    expect(semesterBegin(day("2026-09-28"))).toEqual(day("2026-10-01"));
  });

  test("a begin on the week's Sunday is enough", () => {
    expect(semesterBegin(day("2026-03-09"))).toEqual(day("2026-03-15"));
  });

  test("any day of the week gives the same semester", () => {
    expect(semesterBegin(day("2026-10-04"))).toEqual(day("2026-10-01"));
  });
});

test("semesterWeek counts from the week containing its own begin", () => {
  expect(semesterWeek(day("2025-09-29"))).toBe(1);
  expect(semesterWeek(day("2026-01-05"))).toBe(15);
  const lastWeekOfSummer = day("2025-09-22");
  expect(semesterWeek(lastWeekOfSummer)).toBe(29);
  expect(semesterWeek(day("2026-10-05"))).toBe(2);
});

test("isoWeek is the ISO-8601 calendar week", () => {
  expect(isoWeek(day("2026-09-28"))).toBe(40);
  const firstWeekOf2026 = day("2025-12-29");
  expect(isoWeek(firstWeekOf2026)).toBe(1);
  expect(isoWeek(day("2026-12-28"))).toBe(53);
});

test("cycleCode runs U1, G1, U2, G2 from the university's week 1 of each semester", () => {
  const codes = (...weeks: string[]) => weeks.map((week) => cycleCode(day(week)));
  const lastWeekOfSummer = "2026-09-21";
  expect(semesterWeek(day(lastWeekOfSummer))).toBe(29);
  expect(codes(lastWeekOfSummer)).toEqual(["U1"]);
  expect(codes("2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26")).toEqual([
    "U1",
    "G1",
    "U2",
    "G2",
    "U1",
  ]);
});

test("repeatMatches: G/U by ISO week, G1/G2/U1/U2 by the university's count", () => {
  const weeks = ["2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19"];
  const matching = (type: WeeklyRepeatType) =>
    weeks.filter((week) => repeatMatches(type, day(week)));
  expect(weeks.map((week) => isoWeek(day(week)))).toEqual([40, 41, 42, 43]);
  expect(weeks.map((week) => semesterWeek(day(week)))).toEqual([1, 2, 3, 4]);
  expect(matching("G")).toEqual(["2026-09-28", "2026-10-12"]);
  expect(matching("U")).toEqual(["2026-10-05", "2026-10-19"]);
  expect(matching("U1")).toEqual(["2026-09-28"]);
  expect(matching("G1")).toEqual(["2026-10-05"]);
  expect(matching("U2")).toEqual(["2026-10-12"]);
  expect(matching("G2")).toEqual(["2026-10-19"]);
  expect(matching("A")).toEqual(weeks);
});

test("repeatMatches: ISO week 53 and the following week 1 are both odd", () => {
  expect(repeatMatches("U", day("2026-12-28"))).toBe(true);
  expect(repeatMatches("U", day("2027-01-04"))).toBe(true);
});

test("repeatMatches: SH1 and SH2 meet every week, since their date range is unknown", () => {
  for (const week of ["2026-09-28", "2026-12-28", "2027-01-04"]) {
    expect(repeatMatches("SH1", day(week))).toBe(true);
    expect(repeatMatches("SH2", day(week))).toBe(true);
  }
});

describe("eventsForWeek", () => {
  const monday = day("2025-10-06");
  const event = (startDate: string, endDate?: string, noLectures = true): GlobalEvent => ({
    title: { de: "Ferien", en: "Break" },
    startDate,
    endDate,
    noLectures,
  });
  const week = (...events: GlobalEvent[]) => eventsForWeek(dates({ events }), monday);

  test("an event without an end lasts one day, an end date is included", () => {
    expect([...week(event("2025-10-07")).noLectures]).toEqual([Day.Tuesday]);
    expect([...week(event("2025-10-07", "2025-10-08")).noLectures]).toEqual([
      Day.Tuesday,
      Day.Wednesday,
    ]);
  });

  test("an event over the weekend is listed once in `other`", () => {
    const { events } = week(event("2025-10-10", "2025-10-12"));
    expect(events[Day.Friday]).toHaveLength(1);
    expect(events[Day.other]).toHaveLength(1);
  });

  test("`other` loses its lectures only when the whole week does", () => {
    expect(week(event("2025-10-10", "2025-10-12")).noLectures.has(Day.other)).toBe(false);
    expect(week(event("2025-10-06", "2025-10-12")).noLectures.has(Day.other)).toBe(true);
  });

  test("an event that keeps lectures blocks no day", () => {
    const { events, noLectures } = week(event("2025-10-07", undefined, false));
    expect(events[Day.Tuesday]).toHaveLength(1);
    expect(noLectures.size).toBe(0);
  });

  test("the last day of the lecture period is inside it", () => {
    const { outsidePeriod } = eventsForWeek(dates({ lectureEnd: "2025-10-08" }), monday);
    expect([...outsidePeriod]).toEqual([Day.Thursday, Day.Friday]);
  });

  test("`other` is outside the lecture period only when the whole week is", () => {
    const { outsidePeriod } = eventsForWeek(dates({ lectureEnd: "2025-10-05" }), monday);
    expect(outsidePeriod.has(Day.other)).toBe(true);
  });

  test("without dates nothing is blocked or outside", () => {
    const { noLectures, outsidePeriod } = eventsForWeek(null, monday);
    expect([noLectures.size, outsidePeriod.size]).toEqual([0, 0]);
  });
});

test("compareMeetings: by weekday, date (Saturday before Sunday), start, end", () => {
  const at = (hour: number, minutes = 90) => ({
    startTime: { hour, minute: 0 },
    endTime: { hour: hour + Math.floor(minutes / 60), minute: minutes % 60 },
  });
  const sorted = [
    ...meetingsOf(weekly(Day.Monday, "A", at(8, 60))),
    ...meetingsOf(weekly(Day.Monday, "A", at(8))),
    ...meetingsOf(weekly(Day.Monday, "A", at(10))),
    ...meetingsOf(weekly(Day.Tuesday, "A", at(7))),
    ...meetingsOf(dated("2025-10-11")),
    ...meetingsOf(dated("2025-10-12")),
  ];
  expect([...sorted].reverse().sort(compareMeetings)).toEqual(sorted);
});

describe("meetingsInWeek", () => {
  const holiday = dates({
    events: [
      {
        title: { de: "Feiertag", en: "Holiday" },
        startDate: "2025-10-03",
        noLectures: true,
      },
    ],
  });
  const weekStart = day("2025-09-29");
  const events = eventsForWeek(holiday, weekStart);
  const dates_ = (repeat: Parameters<typeof meetingsInWeek>[0]) =>
    meetingsInWeek(repeat, weekStart, events).map((meeting) => meeting.date);

  test("a weekly rhythm skips no-lectures days and days outside the period", () => {
    expect(events.outsidePeriod.has(Day.Monday)).toBe(true);
    expect(events.noLectures.has(Day.Friday)).toBe(true);
    expect(isoWeek(weekStart) % 2).toBe(0);
    expect(dates_(weekly(Day.Thursday))).toEqual(["2025-10-02"]);
    expect(dates_(weekly(Day.Friday))).toEqual([]);
    expect(dates_(weekly(Day.Monday))).toEqual([]);
    expect(dates_(weekly(Day.Thursday, "G"))).toEqual(["2025-10-02"]);
    expect(dates_(weekly(Day.Thursday, "U"))).toEqual([]);
    expect(dates_(weekly(Day.other))).toEqual([null]);
  });

  test("listed dates win over no-lectures days and the lecture period", () => {
    expect(dates_(dated("2025-09-29", "2025-10-03", "2025-10-04", "2025-10-06"))).toEqual([
      "2025-09-29",
      "2025-10-03",
      "2025-10-04",
    ]);
    const [saturday] = meetingsInWeek(dated("2025-10-04"), weekStart, events);
    expect(saturday.day).toBe(Day.other);
  });
});

test("generalColumn sends SH1/SH2, dates and weekends to `other`", () => {
  expect(generalColumn(weekly(Day.Tuesday, "G"))).toBe(Day.Tuesday);
  expect(generalColumn(weekly(Day.Tuesday, "SH1"))).toBe(Day.other);
  expect(generalColumn(weekly(Day.Tuesday, "SH2"))).toBe(Day.other);
  expect(generalColumn(weekly(Day.other))).toBe(Day.other);
  expect(generalColumn(dated("2025-10-01"))).toBe(Day.other);
});

describe("occurrencesOf", () => {
  test("one date per matching week, both ends of the period included, never for a weekly `other`", () => {
    const range = lectureRange(dates({ lectureEnd: "2025-10-15" }))!;
    const subjects = [
      subject("W", { repeat: weekly(Day.Monday) }),
      subject("G", { repeat: weekly(Day.Wednesday, "G") }),
      subject("O", { repeat: weekly(Day.other) }),
      subject("D", { repeat: dated("2025-10-11", "2025-10-16") }),
    ];
    const got = occurrencesOf(subjects, range, dates({ lectureEnd: "2025-10-15" }));
    expect(got.map((o) => [o.subject.name, o.index, o.date])).toEqual([
      ["G", 1, day("2025-10-01")],
      ["W", 0, day("2025-10-06")],
      ["D", 3, day("2025-10-11")],
      ["W", 0, day("2025-10-13")],
      ["G", 1, day("2025-10-15")],
    ]);
  });

  test("a range across a semester begin switches the four-week rhythm there", () => {
    const range = { start: day("2026-09-14"), end: day("2026-10-11") };
    const got = occurrencesOf([subject("U1", { repeat: weekly(Day.Monday, "U1") })], range, null);
    expect(got.map((o) => o.date)).toEqual([day("2026-09-21"), day("2026-09-28")]);
  });

  test("G/U ignore the semester begin and follow the ISO weeks", () => {
    const range = { start: day("2026-09-14"), end: day("2026-10-11") };
    const got = occurrencesOf([subject("G", { repeat: weekly(Day.Monday, "G") })], range, null);
    expect(got.map((o) => o.date)).toEqual([day("2026-09-14"), day("2026-09-28")]);
  });

  test("lectureRange is null without dates or with an inverted period", () => {
    expect(lectureRange(null)).toBeNull();
    expect(lectureRange(dates({ lectureEnd: "2025-01-01" }))).toBeNull();
  });
});

describe("wallClockInstant", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const instant = (iso: string, hour: number, minute = 0) =>
    wallClockInstant(day(iso), { hour, minute }).toISOString();

  test("follows the DST switch", () => {
    expect(instant("2025-10-20", 8)).toBe("2025-10-20T06:00:00.000Z");
    expect(instant("2025-10-27", 8)).toBe("2025-10-27T07:00:00.000Z");
  });

  test("uses the offset in force at the instant itself, right before a switch too", () => {
    expect(instant("2025-10-26", 1, 30)).toBe("2025-10-25T23:30:00.000Z");
    expect(instant("2026-03-29", 1, 30)).toBe("2026-03-29T00:30:00.000Z");
  });

  test("a time is the university's wall clock, wherever the device is", () => {
    vi.stubEnv("TZ", "America/New_York");
    expect(new Date(2025, 9, 20).getTimezoneOffset()).toBe(240);
    expect(instant("2025-10-20", 8)).toBe("2025-10-20T06:00:00.000Z");
  });
});

test("isoDay: the local calendar day, zero-padded, at any time of day", () => {
  expect(isoDay(new Date(2026, 0, 5))).toBe("2026-01-05");
  expect(isoDay(new Date(2025, 11, 31, 23, 59))).toBe("2025-12-31");
  const dayOfDstSwitch = new Date(2025, 9, 26, 0, 30);
  expect(isoDay(dayOfDstSwitch)).toBe("2025-10-26");
});
