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
