import { render } from "@solidjs/testing-library";
import { onSettled } from "solid-js";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { page } from "vitest/browser";

import { AppShell } from "~/components/ohmtools/app-shell";
import { timetable } from "~/lib/model/testing";
import type { Lesson } from "~/lib/model/lesson";
import type { SemesterEvent } from "~/lib/model/semester";
import { emptyProfile } from "~/lib/profiles/held";
import { CATALOG_MODE, DATES, NOTES, PROFILES } from "~/lib/storage";
import { type App, AppContext, createApp } from "~/state/app";
import { chooseLanguage } from "~/state/language";
import { createLater, LaterContext } from "~/state/later";
import { Grid } from "./grid";
import { LateGrid } from "./late";
import { shownBlocks } from "./shown-blocks";

/** A Wednesday in calendar week 43 */
const WEDNESDAY = new Date(2026, 9, 21, 10, 0, 20);

export const onWednesday = () => {
  beforeEach(() =>
    vi.useFakeTimers({ now: WEDNESDAY, toFake: ["Date", "Temporal"] }),
  );
  afterEach(() => vi.useRealTimers());
};

/** Text has another width in the font that is still on its way. */
const drawn = async () => {
  await frames();
  await document.fonts.ready;
  await frames();
};

export const frames = () =>
  new Promise((shown) =>
    requestAnimationFrame(() => requestAnimationFrame(shown)),
  );

interface Given {
  width?: number;
  height?: number;
  name?: string;
  events?: SemesterEvent[];
  notes?: string;
}

async function store(lessons: Lesson[] | null, given: Given) {
  const { width = 1440, height = 900, name = "Plan A", events = [] } = given;
  await page.viewport(width, height);
  localStorage.clear();
  localStorage.setItem(
    PROFILES.key,
    PROFILES.write([
      {
        ...emptyProfile(name),
        timetables: lessons ? [timetable("A", lessons)] : [],
      },
    ]),
  );
  localStorage.setItem(
    DATES.key,
    DATES.write({
      year: 2026,
      lectureStart: "2026-10-01",
      lectureEnd: "2027-01-22",
      events,
    }),
  );
  if (given.notes) localStorage.setItem(NOTES.key, NOTES.write(given.notes));
  localStorage.setItem(CATALOG_MODE.key, CATALOG_MODE.write("ignore"));
  chooseLanguage("de");
}

/** The grid in a window of that size, on the day above; `null`: a profile without a timetable */
export async function open(
  lessons: Lesson[] | null,
  given: Given = {},
): Promise<App> {
  await store(lessons, given);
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
  await store(lessons, given);
  let app!: App;
  render(() => {
    app = createApp();
    const later = createLater(app);
    onSettled(() => app.setLater(later));
    return (
      <AppContext value={app}>
        <AppShell locale="de" title="Zeiteisen" brand="Zeiteisen">
          <Grid />
          <LaterContext value={later}>
            <LateGrid />
          </LaterContext>
        </AppShell>
      </AppContext>
    );
  });
  await drawn();
  return app;
}

export const block = (name: string) =>
  shownBlocks().find(({ meetings }) =>
    meetings.some(({ lesson }) => lesson.name === name),
  )!.element;

/** The share of an element that is in sight: what its surroundings cut off is not. */
const shareOf = (element: Element) =>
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
