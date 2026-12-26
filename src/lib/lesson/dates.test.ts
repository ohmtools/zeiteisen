import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { nextDate, withDays } from "./dates";
import { dateIn, rowsIn, type StoredDate, type StoredForm } from "./testing";

type Rows = Pick<StoredForm, "weekly" | "dates">;

describe("the date that is added", () => {
  const { cases } = reference<Rows & { today: Day }, StoredDate>(
    "classes-next-date",
  );
  it.each(cases)("$name", ({ given, expected }) =>
    expect(nextDate(rowsIn(given), given.today)).toEqual(dateIn(expected)),
  );
});

describe("the dates after a press in the calendar", () => {
  const { cases } = reference<Rows & { picked: Day[] }, StoredDate[]>(
    "classes-calendar",
  );
  it.each(cases)("$name", ({ given, expected }) =>
    expect(withDays(rowsIn(given), given.picked)).toEqual(expected.map(dateIn)),
  );

  it("leaves the rows that stay what they are", () => {
    const [{ given }] = cases.filter(({ given }) => given.dates.length > 1);
    const rows = rowsIn(given);
    const after = withDays(rows, given.picked);
    expect(rows.dates.every((row) => after.includes(row))).toBe(true);
  });
});
