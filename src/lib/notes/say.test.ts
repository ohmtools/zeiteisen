import { expect, it } from "vitest";

import type { Lead } from "./leads";
import { readLink } from "./link";
import { noticeOf, textInstead } from "./say";
import { inBoth } from "./testing";

it.each([
  ["MA3 Ue 2.1", "MA3 Ue 2.1", "MA3 Ue 2.1"],
  [
    "2026-10-27 10:00 MA3 Ue 2.1",
    "MA3 Ue 2.1, Di 27.10. 10:00",
    "MA3 Ue 2.1, Tue 10/27 10:00",
  ],
  ["2026-10-27 MA3", "MA3, Di 27.10.", "MA3, Tue 10/27"],
  [
    "2026-10-05 2026-10-12 2026-10-26 08:00 ma3",
    "ma3, 5.10., 12.10., 26.10. 08:00",
    "ma3, 10/5, 10/12, 10/26 08:00",
  ],
  ["2026-10-27+ MA3", "MA3, ab Di 27.10.", "MA3, from Tue 10/27"],
  ["2026-10-27- MA3", "MA3, bis Di 27.10.", "MA3, until Tue 10/27"],
  [
    "2026-10-12+ 2026-10-26- MA3",
    "MA3, Mo 12.10.–Mo 26.10.",
    "MA3, Mon 10/12–Mon 10/26",
  ],
])("%s as text", (link, de, en) => {
  expect(inBoth((say) => textInstead(readLink(link)!, say))).toEqual({
    de,
    en,
  });
});

it("the sentences about a link that leads nowhere quote the class", () => {
  const link = readLink("2026-10-27 10:00 MA3 Ue 2.1")!;
  const nowhere = { instead: [], time: "12:00" };
  const leads = [
    { kind: "off" },
    { kind: "elsewhere", profile: "Plan B" },
    { kind: "gone", why: "moved", ...nowhere },
    { kind: "gone", why: "noDateFits", ...nowhere },
    { kind: "gone", why: "noClass", ...nowhere },
  ] as Exclude<Lead, { kind: "found" }>[];
  for (const lead of leads) {
    const { de, en } = inBoth((say) => noticeOf(link, lead, say).text);
    expect.soft(de).toContain("„MA3 Ue 2.1“");
    expect.soft(en).toContain("“MA3 Ue 2.1”");
  }
});
