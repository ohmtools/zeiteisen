import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { type Day, type Moment, momentOf, mondayOf } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import {
  openingColumn,
  openingView,
  openingWeek,
  todayIn,
  type View,
} from "./opening";
import { inEveryZone, setZone } from "./testing";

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
      const now = momentOf(new Date(given.now));
      return { ...opening(now), calendarWeek: mondayOf(now.day) };
    });
    expect(opened).toEqual(cases.map(({ expected }) => expected));
  });
});

it("goes by the zone of the device, not by Berlin's", () => {
  const before = process.env.TZ;
  const { cases } = reference<{ instant: string; timeZone: string }, unknown>(
    "time-opening-zones",
  );
  const opened = cases.map(({ given: { instant, timeZone } }) => {
    setZone(timeZone);
    return opening(momentOf(new Date(instant)));
  });
  setZone(before);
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
      openingView(momentOf(new Date(now)).day, semester),
    ]),
  ).toEqual(cases.map(({ name, expected }) => [name, expected]));
});
