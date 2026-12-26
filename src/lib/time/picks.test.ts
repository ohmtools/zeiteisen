import { describe, expect, it, vi } from "vitest";

import { reference } from "../../../test/reference";
import { type Day, momentNow } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import { isOpening, type Pick, picked, placeAt } from "./picks";
import { inEveryZone, momentAt, setZone } from "./testing";

interface Step {
  at: string;
  pick?: { week?: Day; day?: Column } | "today" | null;
}
interface Shown {
  week: Day;
  day: Column;
  atToday: { phone: boolean; wide: boolean };
}

const shownAfter = (steps: Step[]) => {
  let last: Pick | null = null;
  return steps.map(({ at: text, pick }): Shown => {
    const now = momentAt(text);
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
  vi.useFakeTimers({ now: new Date("2026-10-21T10:00:00Z") });
  setZone("Europe/Berlin");
  const pick = picked(null, momentNow(), { week: "2026-10-26" });
  for (const zone of ["America/New_York", "Asia/Tokyo", "Pacific/Honolulu"]) {
    setZone(zone);
    expect(placeAt(pick, momentNow()).week).toBe("2026-10-26");
  }
  setZone(before);
  vi.useRealTimers();
});
