import { describe, expect, it } from "vitest";
import { m } from "@/i18n";
import { byMonth, captionOf, searchedText, withPicked } from "@/lib/mentionPicker";
import { EMPTY_PICKER, parseMentionQuery, pickerRows, seriesIn, type Series } from "@/lib/mentions";
import { subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import { dayDateLabel, kindName } from "@/lib/subjects";

const TODAY = new Date("2026-10-25T00:00:00");
const range = { start: new Date("2026-10-26T00:00:00"), end: new Date("2026-11-15T00:00:00") };
const ma3 = subject("MA3", {
  kind: ["Ue"],
  group: { category: 2, index: 1 },
  repeat: weekly("monday", "A", { location: "KA.101", professor: "Koch" }),
});
const series = seriesIn([timetable("BEI3", [ma3, subject("PHY")])], null, range);
const dates = series[0].dates;

it("a class is found by its name, kinds in words, group, room and lecturer", () => {
  const text = searchedText(dates[0], {});
  for (const part of ["MA3", "Ue", kindName("Ue"), "2.1", "KA.101", "Koch"]) {
    expect(text).toContain(part);
  }
});

describe("withPicked", () => {
  it("adds and takes out, each date once, and leaves the rest as it is", () => {
    const state = { ...EMPTY_PICKER, query: "ma3" };
    const two = withPicked(withPicked(state, dates.slice(0, 2), true), [dates[1]], true);
    expect([...two.picked.values()]).toEqual(dates.slice(0, 2));
    const one = withPicked(two, [dates[0]], false);
    expect([...one.picked.values()]).toEqual([dates[1]]);
    expect(one.query).toBe("ma3");
    expect(state.picked.size).toBe(0);
  });
});

describe("the caption over the list", () => {
  const caption = (query: string, all: readonly Series[] = series) => {
    const parsed = parseMentionQuery(query, TODAY);
    return captionOf(
      all,
      pickerRows(all, parsed, (entry) => searchedText(entry, {}), TODAY),
      parsed,
    );
  };

  it("names the day or the week that was typed", () => {
    expect(caption("26.10.2026")).toBe(
      m.mention_on_date({ count: 2, date: dayDateLabel("2026-10-26") }),
    );
    expect(caption("ma3 kw45")).toBe(m.mention_in_week({ count: 1, week: "45" }));
  });

  it("says what a press does, that nothing fits or that there are no classes", () => {
    expect(caption("")).toBe(m.mention_next());
    expect(caption("xyz")).toBe(m.mention_none());
    expect(caption("", [])).toBe(m.mention_empty());
  });
});

it("the dates of a class are grouped by month", () => {
  expect(byMonth(dates).map((month) => month.dates.length)).toEqual([1, 2]);
  expect(byMonth(dates).flatMap((month) => month.dates)).toEqual(dates);
  expect(byMonth([])).toEqual([]);
});
