import { expect, test } from "vitest";
import { dated, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import { eventsForWeek } from "@/lib/primitives/week";
import {
  byDay,
  colourKind,
  fitDay,
  generalEntries,
  layoutDay,
  MIN_LANE_PX,
  weekEntries,
  weekFilterMatches,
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

test("listed dates sharing their slot are one block, so ten dates do not fill `other` ten times", () => {
  const repeat = dated("2026-09-23", "2026-09-30", "2026-10-07");
  if (repeat.type !== "I") throw new Error("dated");
  repeat.dates[2].location = "KA.101";
  const entries = generalEntries([timetable("T", [subject("SEM", { repeat })])]);
  expect(entries.map((entry) => entry.dates)).toEqual([
    ["2026-09-23", "2026-09-30"],
    ["2026-10-07"],
  ]);
});

test("the week filter hides only G or U, the four-week rhythms stay", () => {
  const types = ["A", "G", "U", "G1", "G2", "U1", "U2", "SH1", "SH2"] as const;
  const shown = (filter: "all" | "even" | "odd") =>
    types.filter((type) => weekFilterMatches(weekly("monday", type), filter));
  expect(shown("all")).toEqual(types);
  expect(shown("even")).toEqual(types.filter((type) => type !== "U"));
  expect(shown("odd")).toEqual(types.filter((type) => type !== "G"));
});

test("a block takes the colour of its most specific kind", () => {
  expect(colourKind(["SU", "Ue", "Pr"])).toBe("Pr");
  expect(colourKind(["SU", "Tu", "Ue"])).toBe("Ue");
  expect(colourKind(["SU", "S"])).toBe("S");
  expect(colourKind(["SU"])).toBe("SU");
});

test("a column too narrow for every lane gathers the rest, a lone block staying itself", () => {
  const at = (name: string, start: number, end: number) =>
    subject(name, {
      repeat: weekly("monday", "A", {
        startTime: { hour: start, minute: 0 },
        endTime: { hour: end, minute: 0 },
      }),
    });
  const day = layoutDay(
    generalEntries([
      timetable("T", [at("A", 8, 13), at("B", 8, 10), at("C", 9, 11), at("D", 11, 13)]),
    ]),
  );
  const names = (width: number) =>
    fitDay(day, width).map((one) =>
      one.kind === "block"
        ? one.entry.subject.name
        : [one.entries.map((entry) => entry.subject.name).join("+"), one.start, one.end],
    );
  expect(names(3 * MIN_LANE_PX)).toEqual(["A", "B", "C", "D"]);
  expect(names(3 * MIN_LANE_PX - 1)).toEqual(["A", ["B+C", 8 * 60, 11 * 60], "D"]);
});
