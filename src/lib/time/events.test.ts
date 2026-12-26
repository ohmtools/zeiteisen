import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { type Column, COLUMNS } from "~/lib/model/lesson";
import type { Semester, SemesterEvent } from "~/lib/model/semester";
import { allDayOf, eventsIn, isFree, isOutsidePeriod } from "./events";
import { inEveryZone } from "./testing";

type ByColumn = Record<Column, string[]>;
interface Expected {
  events: ByColumn;
  noLectures: Column[];
  outsidePeriod: Column[];
  allDay: { from: Column; to: Column; events: string[] }[];
  allDayOnPhone: ByColumn;
}

const { cases } = reference<
  { semester: Semester | null; monday: Day },
  Expected
>("time-events");

const titles = (events: SemesterEvent[]) => events.map(({ title }) => title.de);

const shown = ({ semester, monday }: (typeof cases)[number]["given"]) => {
  const events = eventsIn(monday, semester);
  return {
    noLectures: COLUMNS.filter((one) => isFree(monday, one, semester)),
    outsidePeriod: COLUMNS.filter((one) =>
      isOutsidePeriod(monday, one, semester),
    ),
    allDay: allDayOf(events).map(({ columns, events }) => ({
      from: columns[0],
      to: columns.at(-1),
      events: titles(events),
    })),
    allDayOnPhone: Object.fromEntries(
      Object.entries(events).map(([column, events]) => [
        column,
        titles(events),
      ]),
    ),
  };
};

const expectedOf = ({ expected }: (typeof cases)[number]) => ({
  noLectures: expected.noLectures,
  outsidePeriod: expected.outsidePeriod,
  allDay: expected.allDay.map(({ from, to, events }) => ({ from, to, events })),
  allDayOnPhone: expected.allDayOnPhone,
});

describe("a week's events", () => {
  it.each(cases)("$name", (one) => {
    expect(shown(one.given)).toEqual(expectedOf(one));
    // The same ones, in the order of the file
    for (const column of COLUMNS)
      expect(one.expected.events[column].toSorted()).toEqual(
        one.expected.allDayOnPhone[column].toSorted(),
      );
  });

  inEveryZone(() => {
    it("are the same", () =>
      expect(cases.map(({ given }) => shown(given))).toEqual(
        cases.map(expectedOf),
      ));
  });
});
