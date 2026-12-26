import { render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { lesson, timetable } from "~/lib/grid/testing";
import type { Lesson } from "~/lib/model/lesson";
import { emptyProfile } from "~/lib/profiles/held";
import { DATES, PROFILES } from "~/lib/storage";
import { type App, AppContext, createApp } from "~/state/app";
import { chooseLanguage } from "~/state/language";
import { captureArtifact } from "../../../test/capture";
import { focusLesson } from "./focus";
import { Grid } from "./grid";
import { shownBlocks } from "./shown-blocks";

/** A Wednesday in calendar week 43 */
const WEDNESDAY = new Date(2026, 9, 21, 10, 0, 20);

const WEEK = [
  lesson("MA3", { group: "2.1" }),
  lesson("MA3", { group: "2.2", column: "tuesday", times: "14:00-15:30" }),
  lesson("PHY", { column: "wednesday", times: "10:15-11:45" }),
  lesson("ELT", { column: "wednesday", times: "14:00-15:30", rhythm: "G" }),
  lesson("ABEND", { column: "other", times: "20:00-21:30" }),
];

beforeEach(() =>
  vi.useFakeTimers({ now: WEDNESDAY, toFake: ["Date", "Temporal"] }),
);
afterEach(() => vi.useRealTimers());

const frames = () =>
  new Promise((shown) =>
    requestAnimationFrame(() => requestAnimationFrame(shown)),
  );

/** The grid in a window of that size, on the day above */
async function open(
  lessons: Lesson[],
  { width = 1440, height = 900 } = {},
): Promise<App> {
  await page.viewport(width, height);
  localStorage.clear();
  localStorage.setItem(
    PROFILES.key,
    PROFILES.write([
      { ...emptyProfile("Plan A"), timetables: [timetable("A", lessons)] },
    ]),
  );
  localStorage.setItem(
    DATES.key,
    DATES.write({
      year: 2026,
      lectureStart: "2026-10-01",
      lectureEnd: "2027-01-22",
      events: [],
    }),
  );
  chooseLanguage("de");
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
  await frames();
  return app;
}

/** As if the time went on; the clock looks at it when the app comes back. */
function goOnTo(hours: number, minutes: number) {
  vi.setSystemTime(new Date(2026, 9, 21, hours, minutes, 5));
  document.dispatchEvent(new Event("visibilitychange"));
  flush();
}
const block = (name: string) =>
  shownBlocks().find(({ meetings }) =>
    meetings.some(({ lesson }) => lesson.name === name),
  )!.element;

/** What ran, and every node that was touched */
async function changedBy(act: () => void) {
  const changed: Node[] = [];
  const watch = new MutationObserver((all) =>
    changed.push(...all.map(({ target }) => target)),
  );
  watch.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  const { artifact } = await captureArtifact(act);
  await frames();
  watch.disconnect();
  return { artifact, changed };
}

describe("only what changes is drawn anew", () => {
  it("nothing where the clock says the same minute", async () => {
    await open(WEEK);
    const { artifact } = await captureArtifact(() => goOnTo(10, 0));
    expect(artifact).toHaveNoDiagnostics();
    expect(artifact).toStayWithinRerunBudget(1);
  });

  it("only the line of now with the next minute", async () => {
    await open(WEEK);
    const { artifact, changed } = await changedBy(() => goOnTo(10, 1));
    expect(artifact).toHaveNoDiagnostics();
    expect(artifact).toStayWithinRerunBudget(12);
    expect(changed).toEqual([document.querySelector(".bg-destructive")]);
  });

  it("only the rings where the mouse goes on to another class", async () => {
    await open(WEEK);
    const over = (name: string) =>
      block(name).dispatchEvent(
        new PointerEvent("pointerover", {
          bubbles: true,
          pointerType: "mouse",
        }),
      );
    over("PHY");
    flush();
    const { artifact, changed } = await changedBy(() => over("MA3"));
    expect(artifact).toHaveNoDiagnostics();
    // Every class asks whether it is meant, and nothing else runs.
    expect(artifact).toStayWithinRerunBudget(12);
    expect(new Set(changed)).toEqual(
      new Set(
        shownBlocks()
          .filter(({ meetings }) =>
            meetings.some(({ lesson }) => ["PHY", "MA3"].includes(lesson.name)),
          )
          .map(({ element }) => element),
      ),
    );
  });

  it("another week keeps its columns, and the classes that are in both", async () => {
    const app = await open(WEEK);
    const [physics, column] = [
      block("PHY"),
      document.querySelector("[data-slides=wednesday]"),
    ];
    const hour = page.getByText("09:00").element();
    app.plan.goTo({ week: "2026-10-26" });
    flush();
    expect(block("ELT")).toBeTruthy();
    expect(block("PHY")).toBe(physics);
    expect(document.querySelector("[data-slides=wednesday]")).toBe(column);
    expect(page.getByText("09:00").element()).toBe(hour);
  });
});

it("three hundred classes are laid out in one pass, without measuring one", async () => {
  const many = Array.from({ length: 300 }, (_, i) =>
    lesson(`FACH${i}`, {
      column: (["monday", "tuesday", "wednesday", "thursday"] as const)[i % 4]!,
      times: ["08:00-09:30", "09:45-11:15", "11:30-13:00"][i % 3]!,
    }),
  );
  const measured = vi.spyOn(Element.prototype, "getBoundingClientRect");
  await open(many);
  expect(
    shownBlocks().reduce((sum, { meetings }) => sum + meetings.length, 0),
  ).toBe(300);
  const isBlock = (one: unknown) =>
    one instanceof Element && one.closest("[data-block]") !== null;
  expect(measured.mock.contexts.filter(isBlock)).toEqual([]);
});

describe("classes that share a block", () => {
  // Four fit side by side, so the last block holds two.
  const CROWD = ["EINS", "ZWEI", "DREI", "VIER", "FUENF"].map((name) =>
    lesson(name),
  );
  const shared = () => block("VIER");
  const opacity = (name: string) =>
    Number(getComputedStyle(block(name)).opacity);

  it("fade only where all of them are meant", async () => {
    const app = await open(CROWD);
    expect(shared()).toBe(block("FUENF"));
    app.dim(({ lesson }) => lesson.name !== "VIER");
    flush();
    await vi.waitFor(() => expect(opacity("EINS")).toBeCloseTo(0.3));
    expect(opacity("VIER")).toBe(1);
    app.dim(() => true);
    flush();
    await vi.waitFor(() => expect(opacity("VIER")).toBeCloseTo(0.3));
  });

  it("light up where one of them is meant", async () => {
    const app = await open(CROWD);
    app.light(({ lesson }) => lesson.name === "FUENF");
    flush();
    expect(shared().className).toContain("ring-2 ring-foreground");
    expect(block("EINS").className).not.toContain("ring-2 ring-foreground");
  });
});

it("the focus goes to a class on another day of a phone, else to the grid", async () => {
  const app = await open(WEEK, { width: 390, height: 844 });
  expect(shownBlocks()).toHaveLength(1);
  focusLesson(app, { timetable: "A", place: 1 });
  expect(app.plan.column()).toBe("tuesday");
  expect(document.activeElement).toBe(block("MA3"));
  focusLesson(app, { timetable: "A", place: 99 });
  expect(document.activeElement).toBe(document.querySelector("[data-grid]"));
});
