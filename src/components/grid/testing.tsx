import { render } from "@solidjs/testing-library";
import { expect } from "vitest";
import { page } from "vitest/browser";

import { frames, renderApp, store, type Stored } from "~/components/testing";
import type { Lesson } from "~/lib/model/lesson";
import type { SemesterEvent } from "~/lib/model/semester";
import { profile, SEMESTER, timetable } from "~/lib/model/testing";
import { type App, AppContext, createApp } from "~/state/app";
import { Grid } from "./grid";
import { GridPopups } from "./grid-popups";
import { shownBlocks } from "./shown-blocks";

/** Text has another width in the font that is still on its way. */
const drawn = async () => {
  await frames();
  await document.fonts.ready;
  await frames();
};

interface Given {
  width?: number;
  height?: number;
  name?: string;
  events?: SemesterEvent[];
  notes?: string;
}

async function storedOf(
  lessons: Lesson[] | null,
  given: Given,
): Promise<Stored> {
  const { width = 1440, height = 900, name = "Plan A", events = [] } = given;
  await page.viewport(width, height);
  return {
    profiles: [profile(name, lessons ? [timetable("A", lessons)] : [])],
    semester: { ...SEMESTER, events },
    notes: given.notes,
  };
}

/** The grid in a window of that size, on the day above; `null`: a profile without a timetable */
export async function open(
  lessons: Lesson[] | null,
  given: Given = {},
): Promise<App> {
  store(await storedOf(lessons, given));
  let app!: App;
  render(() => {
    app = createApp();
    return (
      <AppContext value={app}>
        <div class="flex h-dvh flex-col">
          <Grid />
        </div>
      </AppContext>
    );
  });
  await drawn();
  return app;
}

/** With all that it opens */
export async function openWhole(
  lessons: Lesson[],
  given: Given = {},
): Promise<App> {
  const app = renderApp(await storedOf(lessons, given), () => (
    <>
      <Grid />
      <GridPopups />
    </>
  ));
  await drawn();
  return app;
}

export const block = (name: string) =>
  shownBlocks().find(({ meetings }) =>
    meetings.some(({ lesson }) => lesson.name === name),
  )!.element;

/** The share of an element that is in sight: what its surroundings cut off is not. */
export const shareOf = (element: Element) =>
  new Promise<number>((seen) => {
    const watch = new IntersectionObserver(([{ intersectionRatio }]) => {
      watch.disconnect();
      seen(intersectionRatio);
    });
    watch.observe(element);
  });

/** The innermost elements of a block with that text, whole or in part in sight */
export async function seenIn(name: string, text: string) {
  const all = [...block(name).querySelectorAll("*:not(.sr-only)")].filter(
    (one) => !one.children.length && one.textContent === text,
  );
  const shares = await Promise.all(all.map(shareOf));
  return all.filter((_, i) => shares[i] > 0);
}

export async function expectWhole(name: string, text: string) {
  const seen = await seenIn(name, text);
  expect(seen, `${text} in ${name}`).toHaveLength(1);
  expect(await shareOf(seen[0]), `${text} in ${name}`).toBeGreaterThan(0.99);
  return seen[0].getBoundingClientRect();
}
