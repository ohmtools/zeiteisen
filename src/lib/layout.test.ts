import { expect, test } from "vitest";
import { dated, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import type { Repeat } from "@/lib/primitives/subject";
import { eventsForWeek } from "@/lib/primitives/week";
import {
  byDay,
  colourKind,
  columnOf,
  fitDay,
  generalEntries,
  isWeekFilter,
  layoutDay,
  MIN_LANE_PX,
  nextWeekWithEntries,
  shortestMinutes,
  stillShown,
  weekEntries,
  weekFilterMatches,
} from "@/lib/layout";

const late = { startTime: { hour: 19, minute: 0 }, endTime: { hour: 21, minute: 0 } };

test("the `other` list takes what the hour grid cannot hold, first to last", () => {
  const t = timetable("T", [
    subject("MON", { repeat: weekly("monday") }),
    subject("SAT", { repeat: weekly("other", "G") }),
    subject("SH", { repeat: weekly("tuesday", "SH1") }),
    subject("LATE", { repeat: weekly("monday", "A", late) }),
    subject("DATES", { repeat: dated("2026-09-23", "2026-09-30") }),
  ]);
  const { grid, list } = byDay(generalEntries([t]));
  expect(grid.monday.map((p) => p.entry.subject.name)).toEqual(["MON"]);
  expect(list.map((e) => e.subject.name)).toEqual(["LATE", "SH", "SAT", "DATES"]);
});

test("dates in the `other` list run by date over months and the new year, not by weekday", () => {
  const t = timetable("T", [
    subject("INF", { repeat: dated("2027-01-29") }),
    subject("MA3", { repeat: dated("2027-02-01") }),
    subject("PH1", { repeat: dated("2027-02-03") }),
    subject("SEM", { repeat: dated("2027-02-10", "2026-10-21") }),
    subject("LATER", {
      repeat: {
        type: "I",
        dates: [{ professor: "", location: "", date: "2027-01-29", ...late }],
      },
    }),
    subject("LATE", { repeat: weekly("friday", "A", late) }),
  ]);
  const { list } = byDay(generalEntries([t]));
  expect(list.map((e) => e.subject.name)).toEqual(["LATE", "SEM", "INF", "LATER", "MA3", "PH1"]);
});

test("in a week, weekend dates come Saturday before Sunday", () => {
  const t = timetable("T", [
    subject("SUN", { repeat: dated("2026-09-27") }),
    subject("SAT", { repeat: dated("2026-09-26") }),
    subject("WED", { repeat: dated("2026-09-23") }),
  ]);
  const weekStart = new Date("2026-09-21T00:00:00");
  const entries = weekEntries([t], weekStart, eventsForWeek(null, weekStart));
  const { grid, list } = byDay(entries);
  expect(grid.wednesday.map((p) => p.entry.subject.name)).toEqual(["WED"]);
  expect(list.map((e) => e.subject.name)).toEqual(["SAT", "SUN"]);
});

test("a meeting outside the grid hours is shown under `other`, whatever its day", () => {
  const t = timetable("T", [subject("LATE", { repeat: weekly("wednesday", "A", late) })]);
  const [entry] = generalEntries([t]);
  expect(entry.day).toBe("wednesday");
  expect(columnOf(entry.day, entry.meeting)).toBe("other");
  expect(columnOf(entry.day, { ...late, startTime: { hour: 17, minute: 0 } })).toBe("other");
  const slot = { startTime: { hour: 8, minute: 0 }, endTime: { hour: 19, minute: 0 } };
  expect(columnOf("wednesday", slot)).toBe("wednesday");
  expect(columnOf("other", slot)).toBe("other");
});

test("an empty week names the next class and the column it is in", () => {
  const monday = new Date("2026-09-21T00:00:00");
  const next = (repeat: Parameters<typeof subject>[1]) =>
    nextWeekWithEntries([timetable("T", [subject("A", repeat)])], null, monday)!.first;
  const thursday = next({ repeat: dated("2026-10-08") });
  expect(columnOf(thursday.day, thursday)).toBe("thursday");
  const evening = next({ repeat: weekly("tuesday", "A", late) });
  expect(columnOf(evening.day, evening)).toBe("other");
});

test("open details leave with their class, not on to the one that takes its place in the list", () => {
  const monday = subject("MA3", { repeat: weekly("monday") });
  const wednesday = subject("MA3", { repeat: weekly("wednesday") });
  const shown = (...subjects: Parameters<typeof timetable>[1]) =>
    generalEntries([timetable("T", subjects)]);
  const opened = shown(monday, wednesday).slice(0, 1);
  const names = (entries: ReturnType<typeof shown>) =>
    stillShown(opened, entries).map((entry) => entry.day);
  expect(names(shown(monday, wednesday))).toEqual(["monday"]);
  expect(names(shown(wednesday))).toEqual([]);
});

test("the shortest class counts in every view and week, but not outside the hour grid", () => {
  const slot = (startHour: number, endHour: number, endMinute: number) => ({
    startTime: { hour: startHour, minute: 0 },
    endTime: { hour: endHour, minute: endMinute },
  });
  const both = (repeat: Repeat) => [
    timetable("T", [subject("LONG"), subject("SHORT", { repeat })]),
  ];
  const shortest = (repeat: Repeat) => shortestMinutes(both(repeat), generalEntries(both(repeat)));
  expect(shortest(weekly("tuesday", "A", slot(10, 10, 45)))).toBe(45);
  expect(shortest(weekly("tuesday", "G", slot(10, 10, 45)))).toBe(45);
  const date = { professor: "", location: "", date: "2026-09-23", ...slot(10, 10, 30) };
  const exam: Repeat = { type: "I", dates: [date] };
  expect(shortest(exam)).toBe(90);
  const monday = new Date(2026, 8, 21);
  const shown = weekEntries(both(exam), monday, eventsForWeek(null, monday));
  expect(shortestMinutes(both(exam), shown)).toBe(30);
  expect(shortest(weekly("tuesday", "A", slot(10, 10, 5)))).toBe(15);
  expect(shortest(weekly("other", "A", slot(10, 10, 45)))).toBe(90);
  expect(shortest(weekly("tuesday", "A", slot(19, 19, 30)))).toBe(90);
  expect(shortestMinutes([], [])).toBe(Infinity);
});

test("listed dates sharing their slot are one block, so ten dates do not fill `other` ten times", () => {
  const repeat = dated("2026-09-23", "2026-09-30", "2026-10-07");
  if (repeat.type !== "I") throw new Error("dated");
  repeat.dates[2].location = "KA.101";
  const entries = generalEntries([timetable("T", [subject("SEM", { repeat })])]);
  expect(entries.map((entry) => entry.dates)).toEqual([
    ["2026-09-23", "2026-09-30"],
    ["2026-10-07"],
  ]);
});

test("the week filter hides only G or U, the four-week rhythms stay", () => {
  const types = ["A", "G", "U", "G1", "G2", "U1", "U2", "SH1", "SH2"] as const;
  const shown = (filter: "all" | "even" | "odd") =>
    types.filter((type) => weekFilterMatches(weekly("monday", type), filter));
  expect(shown("all")).toEqual(types);
  expect(shown("even")).toEqual(types.filter((type) => type !== "U"));
  expect(shown("odd")).toEqual(types.filter((type) => type !== "G"));
});

test("a block takes the colour of its most specific kind", () => {
  expect(colourKind(["SU", "Ue", "Pr"])).toBe("Pr");
  expect(colourKind(["SU", "Tu", "Ue"])).toBe("Ue");
  expect(colourKind(["SU", "S"])).toBe("S");
  expect(colourKind(["SU"])).toBe("SU");
});

test("a column too narrow for every lane gathers the rest, a lone block staying itself", () => {
  const at = (name: string, start: number, end: number) =>
    subject(name, {
      repeat: weekly("monday", "A", {
        startTime: { hour: start, minute: 0 },
        endTime: { hour: end, minute: 0 },
      }),
    });
  const day = layoutDay(
    generalEntries([
      timetable("T", [at("A", 8, 13), at("B", 8, 10), at("C", 9, 11), at("D", 11, 13)]),
    ]),
  );
  const names = (width: number) =>
    fitDay(day, width).map((one) =>
      one.kind === "block"
        ? one.entry.subject.name
        : [one.entries.map((entry) => entry.subject.name).join("+"), one.start, one.end],
    );
  expect(names(3 * MIN_LANE_PX)).toEqual(["A", "B", "C", "D"]);
  expect(names(3 * MIN_LANE_PX - 1)).toEqual(["A", ["B+C", 8 * 60, 11 * 60], "D"]);
});

test("only the three filters are one", () => {
  expect(["all", "even", "odd"].every(isWeekFilter)).toBe(true);
  expect(isWeekFilter("week")).toBe(false);
  expect(isWeekFilter(null)).toBe(false);
});
