import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { type Column, COLUMNS } from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import type { View } from "~/lib/time/opening";
import { timetablesIn } from "~/lib/model/testing";
import { clockText } from "~/lib/time/labels";
import { type Filter, gridOf } from "./grid";
import { blocksOf } from "./lanes";

interface Stands {
  class: string;
  dates: Day[];
}
interface Expected {
  columns: Partial<
    Record<
      Column,
      (Stands & { lane: number; lanes: number; from: string; to: string })[]
    >
  >;
  other: Stands[];
  shortest: number | null;
}

const { cases } = reference<
  {
    timetables: unknown;
    view: View;
    filter?: Filter;
    monday?: Day;
    semester?: Semester | null;
  },
  Expected
>("time-grid");

const WIDE = 10_000;

describe("which class stands where", () => {
  it.each(cases)("$name", ({ given, expected }) => {
    const { columns, shortest } = gridOf(
      timetablesIn(given.timetables),
      given.view === "week"
        ? {
            view: "week",
            week: given.monday!,
            semester: given.semester ?? null,
          }
        : { view: "general", filter: given.filter ?? "all" },
    );
    const stands = (meeting: (typeof columns)["other"][number]) => ({
      class: `${meeting.timetable}/${meeting.place}`,
      // A weekly class has a day in the week, too, but nothing says it.
      dates: meeting.lesson.when.rhythm === "I" ? meeting.dates : [],
    });
    const days = COLUMNS.slice(0, 5).map((column) => [
      column,
      blocksOf(columns[column], WIDE).map(
        ({ meetings: [meeting], lane, lanes, start, end }) => ({
          ...stands(meeting),
          lane,
          lanes,
          from: clockText(start),
          to: clockText(end),
        }),
      ),
    ]);
    // Dates are put in order when they are read.
    const inOrder = <S extends Stands>(stands: S) => ({
      ...stands,
      dates: stands.dates.toSorted(),
    });
    expect(shortest).toBe(expected.shortest);
    expect(Object.fromEntries(days)).toEqual(
      Object.fromEntries(
        COLUMNS.slice(0, 5).map((column) => [
          column,
          (expected.columns[column] ?? []).map(inOrder),
        ]),
      ),
    );
    expect(columns.other.map(stands)).toEqual(
      expected.other.map(({ class: name, dates }) =>
        inOrder({ class: name, dates }),
      ),
    );
    const ids = COLUMNS.flatMap((column) => columns[column]).map(
      ({ id }) => id,
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});
