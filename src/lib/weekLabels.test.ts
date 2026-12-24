import { expect, it } from "vitest";
import { m } from "@/i18n";
import { relativeWeekLabel, weekRangeLabel } from "@/lib/weekLabels";

const wednesday = new Date(2026, 9, 21);
const monday = (day: number, month = 9) => new Date(2026, month, day);

it("names a week by its distance from the running one", () => {
  expect(relativeWeekLabel(monday(19), wednesday)).toBe(m.week_this());
  expect(relativeWeekLabel(monday(26), wednesday)).toBe(m.week_following());
  expect(relativeWeekLabel(monday(12), wednesday)).toBe(m.week_last());
  expect(relativeWeekLabel(monday(9, 10), wednesday)).toBe(m.week_in({ count: 3 }));
  expect(relativeWeekLabel(monday(5), wednesday)).toBe(m.week_ago({ count: 2 }));
});

it("counts Sunday to the week that ends with it", () => {
  const sunday = new Date(2026, 9, 25);
  expect(relativeWeekLabel(monday(19), sunday)).toBe(m.week_this());
  expect(relativeWeekLabel(monday(26), sunday)).toBe(m.week_following());
});

it("says from Monday to Sunday, over the end of a month", () => {
  expect(weekRangeLabel(monday(26))).toMatch(/26.*–.*1/);
});
