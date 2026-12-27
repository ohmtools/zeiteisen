import { flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { frames, onWednesday, renderApp } from "~/components/testing";
import { addDays } from "~/lib/days";
import { lesson, profile, SEMESTER, timetable } from "~/lib/model/testing";
import { chooseLanguage } from "~/state/language";
import { Bar } from "./bar";

onWednesday();

async function openBar(width: number, height: number) {
  await page.viewport(width, height);
  const profiles = [profile("Plan A", [timetable("A", [lesson("MA3")])])];
  const app = renderApp({ profiles, semester: SEMESTER }, () => <Bar />);
  await document.fonts.ready;
  await frames();
  return app;
}

/** The button that names the week, and its label */
const weekButton = () =>
  document.querySelector<HTMLElement>("[aria-haspopup=dialog]")!;
const labelIn = (button: HTMLElement) =>
  button.querySelector<HTMLElement>("span > span")!;

describe.each(["de", "en"] as const)("in %s", (language) => {
  it.each([1440, 834])(
    "the week's button is as wide in every week, at %i px",
    async (width) => {
      const app = await openBar(width, 900);
      chooseLanguage(language);
      const first = app.plan.week();
      const widths = new Map<number, string[]>();
      // Near, and where the number has three digits
      const far = Array.from({ length: 106 }, (_, i) => i).filter(
        (i) => i < 12 || i > 94,
      );
      for (const i of far.flatMap((i) => [-i, i])) {
        app.plan.goTo({ week: addDays(first, i * 7) });
        flush();
        const button = weekButton();
        const label = labelIn(button);
        expect(label.scrollWidth, label.textContent).toBeLessThanOrEqual(
          button.clientWidth,
        );
        const width = Math.round(button.getBoundingClientRect().width);
        widths.set(width, [...(widths.get(width) ?? []), label.textContent]);
      }
      expect([...widths.keys()], JSON.stringify([...widths])).toHaveLength(1);
    },
  );
});

/** All there grows with the text: a phone of 360 px with text of 150, 170 and 200 percent */
describe.each([240, 210, 180])(
  "on a phone with large text, as on %i px",
  (width) => {
    /** What is to be seen of the words, from left to right: with "…" they end at their box */
    const wordsIn = (place: Element) =>
      [...place.querySelectorAll("span")]
        .filter((one) => !one.children.length && one.textContent)
        .filter((one) => one.checkVisibility({ visibilityProperty: true }))
        // For screen readers alone
        .filter((one) => getComputedStyle(one).clipPath === "none")
        .map((one) => {
          const range = document.createRange();
          range.selectNodeContents(one);
          const { left, right } = range.getBoundingClientRect();
          const isCut =
            one.scrollWidth > one.clientWidth && one.clientWidth > 0;
          const end = isCut ? one.getBoundingClientRect().right : right;
          return { text: one.textContent, left, right: end };
        });

    it("no word of the filter lies on the next one", async () => {
      const app = await openBar(width, 370);
      app.plan.goTo({ view: "general" });
      flush();
      const list = page.getByRole("tablist", { name: "Wochen" }).element();
      const words = wordsIn(list);
      expect(words.map(({ text }) => text)).toEqual([
        "Alle",
        "Gerade",
        "Ungerade",
      ]);
      const { left, right } = list.getBoundingClientRect();
      const edges = words.flatMap((word) => [word.left, word.right]);
      expect([left, ...edges, right]).toEqual(
        [left, ...edges, right].toSorted((one, other) => one - other),
      );
    });

    it("the week lies on none of the buttons beside it", async () => {
      await openBar(width, 370);
      const icon = (name: string) =>
        page
          .getByRole("button", { name })
          .element()
          .querySelector("svg")!
          .getBoundingClientRect();
      const [week] = wordsIn(labelIn(weekButton()));
      expect(week.text).toBe("Diese Woche");
      expect(week.left).toBeGreaterThanOrEqual(icon("Vorherige Woche").right);
      expect(week.right).toBeLessThanOrEqual(icon("Zu heute springen").left);
    });

    it("the numbers of the days stand apart", async () => {
      await openBar(width, 370);
      const days = page.getByRole("tablist", { name: "Tag" }).element();
      const numbers = wordsIn(days).filter(({ text }) => /\d/.test(text));
      expect(numbers).toHaveLength(5);
      for (const [i, { left }] of numbers.entries())
        if (i) expect(left - numbers[i - 1].right).toBeGreaterThan(3);
    });

    it.each(["de", "en"] as const)(
      "the names of the days stand apart, in %s",
      async (language) => {
        await openBar(width, 370);
        chooseLanguage(language);
        flush();
        const name = language === "de" ? "Tag" : "Day";
        const days = page.getByRole("tablist", { name }).element();
        const names = wordsIn(days).filter(({ text }) => !/\d/.test(text));
        expect(names).toHaveLength(6);
        for (const [i, { left }] of names.entries())
          if (i) expect(left).toBeGreaterThanOrEqual(names[i - 1].right);
        const picked = days.querySelector("[aria-selected=true]")!;
        const ground = picked.getBoundingClientRect();
        const [word] = wordsIn(picked);
        expect(word.left).toBeGreaterThanOrEqual(ground.left);
        expect(word.right).toBeLessThanOrEqual(ground.right);
      },
    );

    it("“Sonst.” is no wider than its box", async () => {
      const app = await openBar(width, 370);
      app.plan.goTo({ column: "other" });
      flush();
      const tab = page.getByRole("tab", { name: "Sonst." }).element();
      const [text] = wordsIn(tab);
      const box = tab.getBoundingClientRect();
      expect(text.left).toBeGreaterThanOrEqual(box.left - 0.5);
      expect(text.right).toBeLessThanOrEqual(box.right + 0.5);
      expect(box.right).toBeLessThanOrEqual(width);
    });
  },
);
