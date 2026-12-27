import { cleanup } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { expect, it } from "vitest";
import { page } from "vitest/browser";

import { onWednesday } from "~/components/testing";
import { lesson } from "~/lib/model/testing";
import { chooseLanguage } from "~/state/language";
import { block, open, shareOf } from "./testing";

onWednesday();

const LONG = "Donaudampfschifffahrtselektrizitätenhauptbetriebswerk";

it("a long list under “Sonstige” scrolls with the hours and does not stretch them", async () => {
  const hour = () => {
    const y = (text: string) =>
      page.getByText(text, { exact: true }).element().getBoundingClientRect().y;
    return y("11:00") - y("10:00");
  };
  await open([lesson("MA3")]);
  const before = hour();
  cleanup();
  const list = Array.from({ length: 20 }, (_, i) =>
    lesson(`ABEND${i}`, { column: "other", times: "19:00-20:30" }),
  );
  await open([lesson("MA3"), ...list]);
  expect(hour()).toBe(before);
  const last = block("ABEND19");
  last.scrollIntoView();
  await expect.element(page.elementLocator(last)).toBeInViewport({ ratio: 1 });
});

it("the hours do not scroll to the side, or the days that slide in would take the next swipe", async () => {
  await open([lesson("MA3")], { width: 390, height: 844 });
  const scroller = document.querySelector("[data-grid]")!.firstElementChild!;
  expect(getComputedStyle(scroller).overflowX).toBe("hidden");
});

it("an all-day event shows its title alone, its days are for the screen reader", async () => {
  await open([lesson("MA3")], {
    events: [
      {
        title: { de: "Rückmeldung", en: "Re-registration" },
        description: { de: "im Portal", en: "online" },
        startDate: "2026-10-22",
        endDate: "2026-10-23",
        noLectures: false,
      },
    ],
  });
  const chip = document.querySelector("[data-chip]")!;
  expect([...chip.children].map(({ textContent }) => textContent)).toEqual([
    "Ganztägig: Do, Fr",
    "Rückmeldung",
  ]);
});

it.each([
  { width: 360, height: 740 },
  { width: 844, height: 390 },
  { width: 568, height: 320 },
])(
  "a long name breaks inside the card at $width × $height, and its button is in reach",
  async (size) => {
    await open(null, { ...size, name: LONG });
    const card = page.getByRole("heading").element().closest(".z-40")!;
    for (const one of card.querySelectorAll("h2, button")) {
      expect(one.scrollWidth).toBeLessThanOrEqual(one.clientWidth);
      // WebKit rounds what the box around it cuts off.
      expect(await shareOf(one)).toBeGreaterThan(0.99);
    }
  },
);

it.each([
  ["de", "Unabhängig von der Woche"],
  ["en", "Regular classes, whatever the week"],
] as const)(
  "the general view says on every phone what it is, in %s",
  async (language, says) => {
    const app = await open([lesson("MA3")], { width: 320, height: 568 });
    chooseLanguage(language);
    app.plan.goTo({ view: "general" });
    flush();
    const line = page.getByText(says).element();
    expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth);
  },
);

it("a short class at the end of the day stands on the ground of its day, not below it", async () => {
  await open([lesson("KURZ", { times: "18:55-19:00" })]);
  const one = block("KURZ");
  const day = one.closest(".border-l")!;
  expect(one.getBoundingClientRect().bottom).toBeLessThanOrEqual(
    day.getBoundingClientRect().bottom,
  );
});

it("in a window at 400 % (320 × 256) the names and numbers of the days stand apart", async () => {
  // Less by what header and bar take
  await open([lesson("MA3")], { width: 320, height: 170 });
  const heads = [
    ...document.querySelectorAll("[data-grid] span[data-slides]"),
  ].filter((head) => /^(Mo|Di|Mi|Do|Fr)/.test(head.textContent));
  expect(heads).toHaveLength(5);
  const places = heads.map((head) => head.getBoundingClientRect());
  for (const [i, { left }] of places.entries())
    if (i) expect.soft(left).toBeGreaterThanOrEqual(places[i - 1].right);
});
