import { expect, test } from "vitest";
import { localized, m } from "@/i18n";
import { allDaySegments, allDayTitle, eventNote } from "@/lib/allday";
import type { GlobalEvent } from "@/lib/primitives/meta";
import { Day } from "@/lib/primitives/subject";
import { dayName } from "@/lib/subjects";

const holiday: GlobalEvent = {
  title: { de: "Feiertag", en: "Holiday" },
  startDate: "2026-11-04",
  noLectures: true,
};
const events = {
  [Day.Monday]: [],
  [Day.Tuesday]: [],
  [Day.Wednesday]: [holiday],
  [Day.Thursday]: [holiday],
  [Day.Friday]: [],
  [Day.other]: [],
};

test("neighbouring days with the same events share one chip", () => {
  expect(allDaySegments(events)).toEqual([{ from: 2, to: 3, events: [holiday] }]);
});

test("a lecture-free event leads its day, then the earlier, then the longer one", () => {
  const event = (en: string, startDate: string, endDate?: string): GlobalEvent => ({
    title: { de: en, en },
    startDate,
    endDate,
    noLectures: false,
  });
  const long = event("Long", "2026-11-02", "2026-11-13");
  const short = event("Short", "2026-11-02", "2026-11-06");
  const late = event("Late", "2026-11-04");
  const [segment] = allDaySegments({ ...events, [Day.Wednesday]: [late, short, long, holiday] }, [
    Day.Wednesday,
  ]);
  expect(segment.events).toEqual([holiday, long, short, late]);
});

test("a phone's single column keeps its own day", () => {
  expect(allDaySegments(events, [Day.Thursday])).toEqual([{ from: 3, to: 3, events: [holiday] }]);
});

test("a chip is named by its days", () => {
  const days = `${dayName(Day.Wednesday)}, ${dayName(Day.Thursday)}`;
  expect(allDayTitle({ from: 2, to: 3, events: [holiday] })).toBe(m.grid_allday_title({ days }));
});

test("an event's note says that lectures are off, what it is and from when to when", () => {
  const description = { de: "Mit Umzug", en: "With a parade" };
  const [off, text, when] = eventNote({ ...holiday, description }).split(" · ");
  expect([off, text]).toEqual([m.grid_no_lectures_note(), localized(description)]);
  expect(when).toMatch(/4.*11|11.*4/);
});

test("one of several days says both ends, one of a single day only that", () => {
  const event = { ...holiday, noLectures: false };
  const oneDay = eventNote(event);
  expect(eventNote({ ...event, endDate: "2026-11-04" })).toBe(oneDay);
  expect(eventNote({ ...event, endDate: "2026-11-06" })).toMatch(/4.*–.*6/);
});
