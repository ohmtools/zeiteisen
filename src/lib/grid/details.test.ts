import { describe, expect, it } from "vitest";

import { sayTime } from "~/lib/testing";
import { momentAt } from "~/lib/time/testing";
import { nameInFull, rhythmOf, whenOf } from "./details";
import { gridOf, type Shown } from "./grid";
import { lesson, timetable } from "~/lib/model/testing";

const WEEK: Shown = { view: "week", week: "2026-10-19", semester: null };
const GENERAL: Shown = { view: "general", filter: "all" };

const meetingOf = (one: ReturnType<typeof lesson>, shown: Shown) =>
  Object.values(gridOf([timetable("BEI3", [one])], shown).columns).flat()[0];

describe("the name in full", () => {
  const module = {
    code: "MA3",
    name: { de: "Mathematik 3", en: "Mathematics 3" },
  };

  it.each([
    ["MA3", "Mathematik 3"],
    ["ma3", "Mathematik 3"],
    ["MA3/B", "Mathematik 3 / B"],
    ["MA3/B/2", "Mathematik 3 / B / 2"],
  ])("%s is %s", (name, full) => {
    expect(nameInFull({ name }, module, "de")).toBe(full);
  });

  it("speaks the language of the app", () => {
    expect(nameInFull({ name: "MA3/B" }, module, "en")).toBe(
      "Mathematics 3 / B",
    );
  });

  it("is the short one where no degree program knows the subject", () => {
    expect(nameInFull({ name: "TEG/B" }, undefined, "de")).toBe("TEG/B");
  });
});

describe("when it is", () => {
  const dated = lesson("LAB", {
    days: ["2026-10-22", "2026-10-29"],
    times: "10:00-12:00",
  });

  it("names the date in its week, in the general view all of them", () => {
    expect(whenOf(meetingOf(dated, WEEK), sayTime.de)).toBe(
      "Do., 22.10. 10:00–12:00",
    );
    expect(whenOf(meetingOf(dated, GENERAL), sayTime.de)).toBe(
      "Do., 22.10., Do., 29.10. 10:00–12:00",
    );
  });

  it("names the day of a weekly class, also of one that stands under “Sonstige”", () => {
    const early = lesson("MA3", { column: "tuesday", times: "07:00-08:30" });
    expect(whenOf(meetingOf(early, WEEK), sayTime.de)).toBe("Di 07:00–08:30");
  });
});

describe("in which weeks, and whether just now", () => {
  const odd = lesson("MA3", { column: "wednesday", rhythm: "U" });
  const now = momentAt("2026-10-21T08:30");

  it.each([
    [odd, WEEK, now, "Ungerade Kalenderwochen · läuft gerade"],
    [odd, GENERAL, null, "Ungerade Kalenderwochen"],
    [lesson("MA3", { column: "wednesday" }), WEEK, now, "läuft gerade"],
    [lesson("MA3"), WEEK, now, ""],
  ] as const)("case %#", (one, shown, now, expected) => {
    expect(rhythmOf(meetingOf(one, shown), now, sayTime.de)).toBe(expected);
  });
});
