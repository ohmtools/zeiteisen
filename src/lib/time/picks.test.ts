import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { type Day, type Moment, momentOf } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import { isOpening, type Pick, picked, placeAt } from "./picks";
import { inEveryZone, setZone } from "./testing";

interface Step {
  at: string;
  pick?: { week?: Day; day?: Column } | "today" | null;
}
interface Shown {
  week: Day;
  day: Column;
  atToday: { phone: boolean; wide: boolean };
}

const at = (text: string): Moment => momentOf(new Date(text));

const shownAfter = (steps: Step[]) => {
  let last: Pick | null = null;
  return steps.map(({ at: text, pick }): Shown => {
    const now = at(text);
    if (pick === "today") last = null;
    else if (pick)
      last = picked(last, now, { week: pick.week, column: pick.day });
    const place = placeAt(last, now);
    return {
      week: place.week,
      day: place.column,
      atToday: {
        phone: isOpening(place, now, true),
        wide: isOpening(place, now, false),
      },
    };
  });
};

describe("how long a pick holds", () => {
  const { cases } = reference<Step[], Shown[]>("time-picks");

  it.each(cases)("$name", ({ given, expected }) =>
    expect(shownAfter(given)).toEqual(expected),
  );

  inEveryZone(() => {
    it("is the same", () =>
      expect(cases.map(({ given }) => shownAfter(given))).toEqual(
        cases.map(({ expected }) => expected),
      ));
  });
});

it("a picked week stays the same Monday on a device that travels", () => {
  const before = process.env.TZ;
  setZone("Europe/Berlin");
  const instant = "2026-10-21T10:00:00Z";
  const pick = picked(null, at(instant), { week: "2026-10-26" });
  for (const zone of ["America/New_York", "Asia/Tokyo", "Pacific/Honolulu"]) {
    setZone(zone);
    expect(placeAt(pick, at(instant)).week).toBe("2026-10-26");
  }
  setZone(before);
});
