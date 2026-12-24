import { describe, expect, it } from "vitest";
import { m } from "@/i18n";
import {
  collectedText,
  kindsLine,
  namesThatFit,
  placeStyle,
  popupContent,
  rowsIn,
  runningNow,
  shareOfHours,
  spokenText,
  whenLines,
} from "@/lib/blocks";
import { generalEntries, weekEntries } from "@/lib/layout";
import { dated, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import { eventsForWeek } from "@/lib/primitives/week";
import { dateLabel, dayName } from "@/lib/subjects";

const MONDAY = new Date(2026, 9, 19);
const at = (hour: number, minute = 0) => new Date(2026, 9, 19, hour, minute);
const PLAN = timetable("BEI3", [
  subject("MA3", { kind: ["SU", "Ue"], group: { category: 2, index: 1 } }),
  subject("PHY"),
  subject("LAB"),
]);
const [ma3, phy, lab] = weekEntries([PLAN], MONDAY, eventsForWeek(null, MONDAY));

describe("placeStyle", () => {
  it("stands as far down as the hour it starts at and is as high as it is long", () => {
    const { top, height } = placeStyle({ lane: 0, lanes: 1, start: 8 * 60, end: 19 * 60 });
    expect(top).toBe("calc(0% + 1px)");
    expect(height).toBe("calc(100% - 2px)");
  });

  it("shares the width with the lanes beside it, 1px apart from them, 2px from the column", () => {
    const { left, right } = placeStyle({ lane: 1, lanes: 2, start: 8 * 60, end: 9 * 60 });
    expect(left).toBe("calc(50% + 1px)");
    expect(right).toBe("calc(0% + 2px)");
  });

  it("is never lower than a quarter of an hour", () => {
    const tooShort = placeStyle({ lane: 0, lanes: 1, start: 8 * 60, end: 8 * 60 + 5 });
    const quarter = placeStyle({ lane: 0, lanes: 1, start: 8 * 60, end: 8 * 60 + 15 });
    expect(tooShort.height).toBe(quarter.height);
  });
});

it("the now-line runs from the first hour to the last and is gone outside of them", () => {
  expect(shareOfHours(at(8))).toBe(0);
  expect(shareOfHours(at(13, 30))).toBe(0.5);
  expect(shareOfHours(at(19))).toBe(1);
  expect(shareOfHours(at(7, 59))).toBeNull();
  expect(shareOfHours(at(19, 1))).toBeNull();
});

it("three lines fit exactly at the hour floor", () => {
  const rem = 16;
  const threeLines = 3 * rem + rem / 2 + 4;
  expect(rowsIn(60, threeLines, rem)).toBe(3);
  expect(rowsIn(60, threeLines - 1, rem)).toBe(2);
  expect(rowsIn(90, threeLines, rem)).toBe(4);
});

describe("a block's texts", () => {
  it("name kinds and group", () => {
    expect(kindsLine(ma3)).toBe("SU, Ue · 2.1");
    expect(kindsLine(phy)).toBe("SU");
  });

  it("say day, time and timetable where the column does it for the eye", () => {
    expect(spokenText(ma3, true, false)).toBe(`${dayName("monday")}, 08:00–09:30, BEI3`);
    expect(spokenText(ma3, false, true)).toBe(`BEI3, ${m.block_noted()}`);
  });

  it("say when in the list: the date, how many there are, or the weekday", () => {
    const general = (repeat: ReturnType<typeof weekly>) =>
      generalEntries([timetable("T", [subject("X", { repeat })])])[0];
    const time = "08:00–09:30";
    expect(whenLines(general(dated("2026-10-24")))).toEqual([dateLabel("2026-10-24"), time]);
    expect(whenLines(general(dated("2026-10-24", "2026-10-31")))).toEqual([
      m.slot_dates({ count: 2 }),
      time,
    ]);
    expect(whenLines(general(weekly("monday", "SH1")))).toEqual([dayName("monday"), time]);
    expect(whenLines(general(weekly("other")))).toEqual([time]);
  });
});

describe("classes that do not fit side by side", () => {
  it("are named up to the last line, which counts the rest or names the kinds", () => {
    expect(namesThatFit([ma3, phy, lab], 4)).toEqual({ shown: [ma3, phy, lab], more: 0 });
    expect(namesThatFit([ma3, phy, lab], 3)).toEqual({ shown: [ma3], more: 2 });
    expect(namesThatFit([ma3, phy, lab], 1)).toEqual({ shown: [], more: 3 });
  });

  it("are read out with their time and names", () => {
    const text = m.grid_collected({
      when: `${dayName("monday")}, 08:00–10:15`,
      subjects: "MA3, PHY",
    });
    const place = { start: 8 * 60, end: 10 * 60 + 15 };
    expect(collectedText([ma3, phy], place, false)).toBe(text);
    expect(collectedText([ma3, phy], place, true)).toBe(`${text}, ${m.block_noted()}`);
  });
});

it("a class runs from its first minute up to its last, on its own day", () => {
  expect(runningNow(ma3, at(8))).toBe(true);
  expect(runningNow(ma3, at(9, 29))).toBe(true);
  expect(runningNow(ma3, at(9, 30))).toBe(false);
  expect(runningNow(ma3, new Date(2026, 9, 20, 8))).toBe(false);
});

describe("popupContent", () => {
  it("shows one class at once, several as a list", () => {
    expect(popupContent([ma3], [ma3, phy])).toEqual({
      content: { kind: "details", entry: ma3 },
      gone: false,
    });
    expect(popupContent([ma3, phy], [ma3, phy]).content).toEqual({
      kind: "list",
      entries: [ma3, phy],
    });
  });

  it("stays a list when one of several is left", () => {
    expect(popupContent([ma3, phy], [phy])).toEqual({
      content: { kind: "list", entries: [phy] },
      gone: false,
    });
  });

  it("keeps what it showed once all of it is gone", () => {
    expect(popupContent([ma3], [phy])).toEqual({
      content: { kind: "details", entry: ma3 },
      gone: true,
    });
  });
});
