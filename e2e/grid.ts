import { expect, type Locator, type Page } from "@playwright/test";

import type { App } from "./app";
import {
  dated,
  DEGREE,
  profile,
  subject,
  timetable,
  weekly,
  type Profile,
  type Subject,
} from "./data";

export const LEFT = -1;
export const RIGHT = 1;

export const plan = (subjects: Subject[], locked = false): Profile[] => [
  profile("Plan A", [timetable("BEI3", subjects)], locked),
];

/** Three classes at once on Wednesday, more than a narrow column holds side by side */
export const CROWDED: Subject[] = [
  subject("ELT", { repeat: weekly("wednesday", "A", "08:00–09:30", "WE.101") }),
  subject("DIG", {
    kind: ["Pr"],
    group: "4.1",
    repeat: weekly("wednesday", "A", "08:00–11:00", "KA.204"),
  }),
  subject("PHY", { repeat: weekly("wednesday", "A", "08:30–10:30", "WE.001") }),
  subject("ELT", {
    kind: ["Ue"],
    repeat: weekly("friday", "A", "08:00–09:30", "WE.101"),
  }),
];

/** What stands under “Sonstige”, each for a reason of its own */
export const OTHERS: Subject[] = [
  subject("FRUEH", {
    repeat: weekly("tuesday", "A", "07:00–08:30", "WE.101"),
  }),
  subject("ABEND", {
    repeat: weekly("wednesday", "A", "18:00–19:30", "WE.102"),
  }),
  subject("BLOCK", { repeat: weekly("other", "A", "10:00–11:30") }),
  subject("SAM", { repeat: dated(["2026-10-24"], "09:00–12:00", "WE.103") }),
];

/** Everything the details of a class can say */
export const FULL_CLASS = subject("MA3/B", {
  kind: ["SU", "Ue"],
  group: "2.1",
  degreeProgram: "B-EI",
  onDemand: true,
  note: "Taschenrechner mitbringen",
  repeat: weekly("wednesday", "U", "09:45–11:15", "KA.101", "Prof. Gauß"),
});

export const HALVES = {
  subjects: [
    {
      ...DEGREE.subjects[0],
      sws: { lecture: 2.5, exercise: 1, laboratory: 0.5 },
      lp: 7.5,
    },
  ],
};

export type Box = { x: number; y: number; width: number; height: number };

/** Where it is once it no longer moves */
export async function resting(one: Locator): Promise<Box> {
  await expect(one).toBeVisible();
  let last: Box | null = null;
  await expect(async () => {
    const box = await one.boundingBox();
    const before = last;
    last = box;
    expect(box).not.toBeNull();
    expect(box).toEqual(before);
  }).toPass({ intervals: [50] });
  return last!;
}

/** The label of an hour, without a name for screen readers */
export const hour = (app: App, text: string) =>
  app.grid.getByText(text, { exact: true });

/** How high an hour is, by the labels at its beginning and end */
export async function hourHeight(app: App, from = 10, to = 12) {
  const at = async (one: number) =>
    (await resting(hour(app, `${String(one).padStart(2, "0")}:00`))).y;
  return ((await at(to)) - (await at(from))) / (to - from);
}

/** One finger over the grid. The events are made up: WebKit and Firefox take no real touches from Playwright. */
export async function drag(
  on: Locator,
  points: [x: number, y: number][],
  end: "touchend" | "touchcancel" = "touchend",
) {
  const touch = ([clientX, clientY]: [number, number]) => [
    { identifier: 1, clientX, clientY },
  ];
  const [first, ...rest] = points;
  const send = (type: string, touches: object[], changedTouches: object[]) =>
    on.dispatchEvent(type, {
      touches,
      targetTouches: touches,
      changedTouches,
      bubbles: true,
      cancelable: true,
    });
  await send("touchstart", touch(first!), touch(first!));
  for (const point of rest) await send("touchmove", touch(point), touch(point));
  await send(end, [], touch(points.at(-1)!));
}

/** Across the middle of the grid, starting on what is given */
export async function swipe(app: App, direction: -1 | 1, on = app.grid) {
  const { x, y, width, height } = (await app.grid.boundingBox())!;
  const middle = x + width / 2;
  await drag(
    on === app.grid ? hour(app, "10:00").or(emptyOther(app)).first() : on,
    [-100, -50, 0, 50, 100].map((by) => [
      middle + direction * by,
      y + height / 2,
    ]),
  );
}

const emptyOther = (app: App) => app.grid.getByText("Nichts an anderen Tagen");

export const dayBar = (page: Page) =>
  page.getByRole("tablist", { name: /^(Tag|Day)$/ });

export const shownDay = (page: Page) =>
  dayBar(page).getByRole("tab", { selected: true });

/** The button that names the week and opens the calendar */
export const weekButton = (app: App, number: number) =>
  app.button(new RegExp(`(KW|CW) ${number}\\b`));

export const details = (app: App) =>
  app.page.getByRole("dialog", { name: "Termin", exact: true });

/** The clock goes on, and the app is looked at again */
export async function comeBackAt(page: Page, time: string) {
  await page.clock.setFixedTime(time);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
}

export const expectNoScrolling = async (page: Page) =>
  expect(
    await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { width: scrollWidth, height: scrollHeight };
    }),
  ).toEqual(page.viewportSize());

export async function expectInWindow(one: Locator) {
  const { x, y, width, height } = await resting(one);
  const window = one.page().viewportSize()!;
  expect(x).toBeGreaterThanOrEqual(0);
  expect(y).toBeGreaterThanOrEqual(0);
  expect(x + width).toBeLessThanOrEqual(window.width + 0.5);
  expect(y + height).toBeLessThanOrEqual(window.height + 0.5);
}
