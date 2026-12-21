import { expect, test } from "vitest";
import { dated, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import type { Repeat } from "@/lib/primitives/subject";
import { eventsForWeek } from "@/lib/primitives/week";
import {
  byDay,
  columnOf,
  generalEntries,
  nextWeekWithEntries,
  shortestMinutes,
  weekEntries,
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
  expect(list.map((e) => e.subject.name)).toEqual(["LATE", "SH", "DATES", "SAT"]);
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
  // In no odd week, and under `other` in the general view.
  expect(shortest(weekly("tuesday", "G", slot(10, 10, 45)))).toBe(45);
  const date = { professor: "", location: "", date: "2026-09-23", ...slot(10, 10, 30) };
  // A listed date counts in its own week, not in all the others.
  const exam: Repeat = { type: "I", dates: [date] };
  expect(shortest(exam)).toBe(90);
  const monday = new Date(2026, 8, 21);
  const shown = weekEntries(both(exam), monday, eventsForWeek(null, monday));
  expect(shortestMinutes(both(exam), shown)).toBe(30);
  // Drawn as 15 minutes.
  expect(shortest(weekly("tuesday", "A", slot(10, 10, 5)))).toBe(15);
  // Never in the hour grid.
  expect(shortest(weekly("other", "A", slot(10, 10, 45)))).toBe(90);
  expect(shortest(weekly("tuesday", "A", slot(19, 19, 30)))).toBe(90);
  expect(shortestMinutes([], [])).toBe(Infinity);
});
