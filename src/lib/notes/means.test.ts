import { expect, it } from "vitest";

import { lesson } from "~/lib/model/testing";
import { minutesOf } from "~/lib/time/testing";
import { hasName, labelFor, namesDayOf } from "./means";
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
  expect(hasName(link, named)).toBe(true);
  expect(labelFor(link, named)).toBeDefined();
  expect(link.label).toBe("ÜT Ue 2.1".normalize(typed));
});
