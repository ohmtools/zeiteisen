import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { frames, onWednesday } from "~/components/testing";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { captureArtifact } from "../../../test/capture";
import { focusLesson } from "./focus";
import { shownBlocks } from "./shown-blocks";
import { block, open, openWhole, shareOf } from "./testing";

onWednesday();

const WEEK = [
  lesson("MA3", { group: "2.1" }),
  lesson("MA3", { group: "2.2", column: "tuesday", times: "14:00-15:30" }),
  lesson("PHY", { column: "wednesday", times: "10:15-11:45" }),
  lesson("ELT", { column: "wednesday", times: "14:00-15:30", rhythm: "G" }),
  lesson("ABEND", { column: "other", times: "20:00-21:30" }),
];

/** As if the time went on; the clock looks at it when the app comes back. */
function goOnTo(hours: number, minutes: number) {
  vi.setSystemTime(new Date(2026, 9, 21, hours, minutes, 5));
  document.dispatchEvent(new Event("visibilitychange"));
  flush();
}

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

  it("the rings go with a class that leaves under a resting mouse", async () => {
    const app = await open([
      lesson("PHY", { group: "2.1", rhythm: "U" }),
      lesson("PHY", { group: "2.2", column: "tuesday" }),
    ]);
    const isRinged = () => block("PHY").className.includes("ring-1");
    block("PHY").dispatchEvent(
      new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
    );
    flush();
    expect(isRinged()).toBe(true);
    app.plan.goTo({ week: "2026-10-26" });
    flush();
    expect(isRinged()).toBe(false);
  });

  it("the mouse rings a class of the same name, however its umlauts are stored", async () => {
    const [name, inTwo] = ["NFC", "NFD"].map((form) => "ÜT".normalize(form));
    await open([lesson(name), lesson(inTwo, { column: "tuesday" })]);
    block(name).dispatchEvent(
      new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
    );
    flush();
    expect(block(inTwo).className).toContain("ring-1");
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
    await expect.poll(() => opacity("EINS")).toBeCloseTo(0.3);
    expect(opacity("VIER")).toBe(1);
    app.dim(() => true);
    flush();
    await expect.poll(() => opacity("VIER")).toBeCloseTo(0.3);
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

describe("a phone's “Sonstige” begins at its beginning", () => {
  const LONG = Array.from({ length: 12 }, (_, i) =>
    lesson(`ABEND${i}`, { column: "other", times: "20:00-21:30" }),
  );
  /** Its hours are high, and it runs at 16:10. */
  const SHORT = lesson("KURZ", { column: "wednesday", times: "16:00-16:45" });
  const scroller = () =>
    document.querySelector<HTMLElement>("[data-grid]")!.firstElementChild!;
  const openLate = async () => {
    vi.setSystemTime(new Date(2026, 9, 21, 16, 10));
    const app = await open([SHORT, ...LONG], { width: 360, height: 560 });
    const goTo = (to: Parameters<typeof app.plan.goTo>[0]) => {
      app.plan.goTo(to);
      flush();
    };
    return { app, goTo };
  };

  it("and back on a weekday the hours stand where they were", async () => {
    const { goTo } = await openLate();
    const hours = scroller().scrollTop;
    expect(hours).toBeGreaterThan(300);
    goTo({ column: "other" });
    expect(scroller().scrollTop).toBe(0);
    goTo({ column: "thursday" });
    expect(scroller().scrollTop).toBe(hours);
    goTo({ column: "friday" });
    expect(scroller().scrollTop).toBe(hours);
  });

  it("in another week and in “Allgemein”, too", async () => {
    const { app, goTo } = await openLate();
    goTo({ column: "other" });
    scroller().scrollTop = 200;
    goTo({ week: "2026-10-26" });
    expect(scroller().scrollTop).toBe(0);
    scroller().scrollTop = 200;
    goTo({ view: "general" });
    expect(scroller().scrollTop).toBe(0);
    scroller().scrollTop = 200;
    app.plan.setFilter("even");
    flush();
    expect(scroller().scrollTop).toBe(0);
  });

  it("in another profile, too: its only class is in sight", async () => {
    const { app, goTo } = await openLate();
    goTo({ column: "other" });
    scroller().scrollTop = 1000;
    const few = [SHORT, lesson("BLOCK", { column: "other" })];
    app.profiles.apply(({ profiles }) => ({
      profiles: [...profiles, profile("Plan B", [timetable("A", few)])],
      open: "Plan B",
    }));
    flush();
    expect(await shareOf(block("BLOCK"))).toBeGreaterThan(0.99);
  });
});

it("a class far down in “Sonstige” that a link of the notes leads to comes into sight", async () => {
  const names = Array.from({ length: 20 }, (_, i) => `ABEND${i}`);
  const app = await openWhole(
    names.map((name) => lesson(name, { column: "other" })),
    { width: 360, height: 560 },
  );
  app.plan.goTo({ column: "other" });
  app.light(({ lesson }) => lesson.name === "ABEND19");
  flush();
  await expect.poll(() => shareOf(block("ABEND19"))).toBeGreaterThan(0.99);
});

it("a finger on a zoomed page moves the page, and goes to no other day", async () => {
  const app = await open(WEEK, { width: 390, height: 844 });
  const grid = document.querySelector<HTMLElement>("[data-grid]")!;
  const swipe = () => {
    const touch = (type: string, ...at: number[]) => {
      const touches = at.map((x) => ({ target: grid, clientX: x, clientY: 9 }));
      grid.dispatchEvent(Object.assign(new Event(type), { touches }));
    };
    touch("touchstart", 300);
    touch("touchmove", 100);
    touch("touchend");
    flush();
  };
  const zoomTo = (scale: number) => {
    vi.spyOn(visualViewport!, "scale", "get").mockReturnValue(scale);
    visualViewport!.dispatchEvent(new Event("resize"));
    flush();
  };
  zoomTo(2);
  swipe();
  expect(app.plan.column()).toBe("wednesday");
  expect(getComputedStyle(grid).touchAction).toBe("manipulation");
  zoomTo(1);
  swipe();
  expect(app.plan.column()).toBe("thursday");
  expect(getComputedStyle(grid).touchAction).toBe("pan-y pinch-zoom");
});
