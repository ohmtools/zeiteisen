import { expect, it } from "vitest";

import { lesson } from "~/lib/model/testing";
import { minutesOf } from "~/lib/time/testing";
import { isOutside, labelFor, namesDayOf } from "./means";
import { classLinksIn, linesOf } from "./read";

const isNamed = (link: string, day: string, clock: string) =>
  namesDayOf(
    classLinksIn(linesOf(link))[0],
    lesson("MA3", { kinds: ["Ue"], group: "2.1" }),
    { day, start: minutesOf(clock) },
  );

it.each([
  ["a day at its time", "@[2026-10-27 10:00 MA3 Ue 2.1]", true],
  ["a day at another time", "@[2026-10-27 08:00 MA3 Ue 2.1]", false],
  ["another day", "@[2026-10-28 10:00 MA3 Ue 2.1]", false],
  ["one of several days", "@[2026-10-20 2026-10-27 10:00 MA3 Ue 2.1]", true],
  ["the day of another group", "@[2026-10-27 10:00 MA3 Ue 2.2]", false],
  ["every date, which names no day", "@[MA3 Ue 2.1]", false],
])("a date is named by %s: %s", (_, link, isOne) => {
  expect(isNamed(link, "2026-10-27", "10:00")).toBe(isOne);
});

it.each([
  ["NFC", "NFD"],
  ["NFD", "NFC"],
])("a link in %s means its class in %s", (typed, stored) => {
  const [link] = classLinksIn(linesOf(`@[ÜT Ue 2.1]`.normalize(typed)));
  const named = lesson("Üt".normalize(stored), { kinds: ["Ue"], group: "2.1" });
  expect(labelFor(link, named)).toBeDefined();
  expect(link.label).toBe("ÜT Ue 2.1".normalize(typed));
});

it.each([
  ["the day before", "2026-10-04", true],
  ["the first day", "2026-10-05", false],
  ["the last day", "2026-11-13", false],
  ["the day after", "2026-11-14", true],
  ["days before and after", "2026-10-04 2026-11-14", true],
  ["one day of several within", "2026-10-04 2026-10-05", false],
  ["until a day before", "2026-10-04-", true],
  ["until the first day", "2026-10-05-", false],
  ["from a day before", "2026-10-04+", false],
  ["from the last day", "2026-11-13+", false],
  ["from the day after", "2026-11-14+", true],
  ["a span before", "2026-09-01+ 2026-10-04-", true],
  ["a span after", "2026-11-14+ 2026-12-01-", true],
  ["a span around it", "2026-10-04+ 2026-11-14-", false],
  ["until before and from after", "2026-11-14+ 2026-10-04-", true],
  ["until before and from within", "2026-11-13+ 2026-10-04-", false],
  ["every date", "", false],
])("outside the lecture period: %s", (_, days, isOut) => {
  const [link] = classLinksIn(linesOf(`@[${days} MA3]`));
  const period = { lectureStart: "2026-10-05", lectureEnd: "2026-11-13" };
  expect(isOutside(link, period)).toBe(isOut);
});
