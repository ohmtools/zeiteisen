import { expect, it, vi } from "vitest";

import { reference } from "../../../test/reference";
import { type Day, type Moment, momentNow, mondayOf } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import {
  openingClass,
  openingColumn,
  openingView,
  openingWeek,
  todayIn,
  type View,
} from "./opening";
import { inEveryZone, minutesOf, momentAt, setZone } from "./testing";

const { cases } = reference<
  { now: string },
  { week: Day; day: Column; today: Column | null; calendarWeek: Day }
>("time-opening");
const opening = (now: Moment) => {
  const week = openingWeek(now.day);
  return { week, day: openingColumn(now), today: todayIn(week, now.day) };
};

inEveryZone(() => {
  it("opens on the week and day of its own clock", () => {
    const opened = cases.map(({ given }) => {
      const now = momentAt(given.now);
      return { ...opening(now), calendarWeek: mondayOf(now.day) };
    });
    expect(opened).toEqual(cases.map(({ expected }) => expected));
  });
});

it("goes by the zone of the device, not by Berlin's", () => {
  const before = process.env.TZ;
  vi.useFakeTimers();
  const { cases } = reference<{ instant: string; timeZone: string }, unknown>(
    "time-opening-zones",
  );
  const opened = cases.map(({ given: { instant, timeZone } }) => {
    setZone(timeZone);
    vi.setSystemTime(instant);
    return opening(momentNow());
  });
  setZone(before);
  vi.useRealTimers();
  expect(opened).toEqual(cases.map(({ expected }) => expected));
});

it("begins with the week while there are lectures ahead in it", () => {
  const { cases } = reference<
    {
      now: string;
      semester: { lectureStart: Day; lectureEnd: Day } | null;
    },
    View
  >("time-view");
  expect(
    cases.map(({ name, given: { now, semester } }) => [
      name,
      openingView(momentAt(now).day, semester),
    ]),
  ).toEqual(cases.map(({ name, expected }) => [name, expected]));
});

it.each([
  ["07:00", [], null],
  ["07:00", ["08:00-09:30", "10:00-11:30"], "08:00-09:30"],
  ["08:00", ["08:00-09:30", "10:00-11:30"], "08:00-09:30"],
  ["09:29", ["08:00-09:30", "10:00-11:30"], "08:00-09:30"],
  ["09:30", ["08:00-09:30", "10:00-11:30"], "10:00-11:30"],
  ["09:45", ["14:00-15:30", "10:00-11:30"], "10:00-11:30"],
  ["16:00", ["08:00-18:00", "15:45-17:15", "17:30-19:00"], "15:45-17:15"],
  ["17:20", ["08:00-18:00", "15:45-17:15", "17:30-19:00"], "08:00-18:00"],
  ["15:30", ["08:00-09:30", "14:00-15:30"], null],
] as const)("at %s with %j it opens at %s", (now, classes, expected) => {
  const spanOf = (times: string) => {
    const [start, end] = times.split("-").map(minutesOf);
    return { start, end };
  };
  expect(openingClass(classes.map(spanOf), minutesOf(now))).toEqual(
    expected && spanOf(expected),
  );
});
