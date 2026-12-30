import { flush } from "solid-js";
import { describe, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import { frames, onWednesday } from "~/components/testing";
import { lesson } from "~/lib/model/testing";
import { shownBlocks } from "./shown-blocks";
import { block, expectWhole, open, openWhole, seenIn } from "./testing";

onWednesday();

/** A tablet: two classes at once leave each of them about 50 px. */
const TABLET = { width: 834, height: 1194 };

/** The innermost element that holds the name */
const nameIn = (name: string) =>
  [...block(name).querySelectorAll<HTMLElement>("*")].find(
    (one) => !one.children.length && one.textContent === name,
  )!;

const inGeneral = async (...given: Parameters<typeof open>) => {
  const app = await open(...given);
  app.plan.goTo({ view: "general" });
  flush();
  for (const slide of document.getAnimations()) slide.finish();
  await frames();
  return app;
};

describe("a name of two lines", () => {
  const LONG = "Einführung in die Informatik";

  it.fails("in a low window gives way to the room", async () => {
    await open([lesson(LONG, { room: "KA.102" })], {
      width: 1026,
      height: 593,
    });
    await expectWhole(LONG, "KA.102");
  });

  it("stands above the room where there is height for both", async () => {
    await open([lesson(LONG, { room: "KA.102" })], { width: 1026 });
    expect(nameIn(LONG).clientHeight).toBe(32);
    await expectWhole(LONG, "KA.102");
  });
});

describe("a block with one line left under the group", () => {
  const LOW = { room: "KA.101", rhythm: "G", times: "08:00-08:45" } as const;

  it("says the rhythm and the room in it where it is wide enough", async () => {
    await inGeneral([lesson("ELT", LOW)], { height: 640 });
    const rhythm = await expectWhole("ELT", "gerade KW");
    const room = await expectWhole("ELT", "KA.101");
    expect(room.y).toBeCloseTo(rhythm.y, -0.5);
    expect(room.x).toBeGreaterThan(rhythm.right);
  });

  it.fails(
    "says the rhythm in short where only that fits beside the room",
    async () => {
      await inGeneral([lesson("ELT", LOW), lesson("PHY", LOW)], {
        height: 640,
      });
      await expectWhole("ELT", "KA.101");
    },
  );

  it("else the rhythm alone, not half of the room", async () => {
    await inGeneral([lesson("ELT", LOW), lesson("PHY", LOW)], {
      ...TABLET,
      height: 640,
    });
    await expectWhole("ELT", "gerade");
    expect(await seenIn("ELT", "KA.101")).toEqual([]);
  });

  it("without a room the rhythm, or that its dates are unclear", async () => {
    const times = "08:00-08:45";
    const all = [
      lesson("ELT", { times, rhythm: "G", group: "2.1" }),
      lesson("HALB", { times, rhythm: "SH1", column: "tuesday" }),
    ];
    const app = await open(all, { height: 640 });
    await expectWhole("HALB", "Zeitraum unklar");
    app.plan.goTo({ view: "general" });
    flush();
    await frames();
    await expectWhole("ELT", "gerade KW");
  });
});

it("a room wider than its block runs out on both sides alike and is not cut", async () => {
  const room = "KA.101/102/103";
  await open([lesson("ELT", { room }), lesson("PHY")], TABLET);
  const text = await expectWhole("ELT", room);
  const { x, width } = block("ELT").getBoundingClientRect();
  expect(text.width).toBeGreaterThan(width);
  expect(text.x + text.width / 2).toBeCloseTo(x + width / 2, 0);
});

describe("a long room with free lines below it", () => {
  const room = "KA.101/102/103";

  it.fails("does not run into the class beside it", async () => {
    await open([lesson("ELT", { room }), lesson("PHY")], { width: 1100 });
    const text = await expectWhole("ELT", room);
    const { right } = block("ELT").getBoundingClientRect();
    expect(text.right).toBeLessThanOrEqual(right);
  });

  it("stays on one line where it fits", async () => {
    await open([lesson("ELT", { room })], { width: 1100 });
    expect((await expectWhole("ELT", room)).height).toBe(16);
  });
});

it("the kinds give way in a narrow block, the group is not cut", async () => {
  const crowded = lesson("ELT", { kinds: ["SU", "Ue", "Pr"], group: "12.10" });
  await open([crowded, lesson("PHY")], TABLET);
  const [kinds, group] = block("ELT").querySelectorAll(".text-block-kind > *");
  expect(group.textContent).toBe(" · 12.10");
  await expectWhole("ELT", " · 12.10");
  expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth);
  expect(kinds.scrollWidth).toBeGreaterThan(kinds.clientWidth);
});

it("a word wider than its block ends in “…”, the others stand on their own lines", async () => {
  await open(
    [lesson("Regelungstechnik und Mess Technik"), lesson("PHY")],
    TABLET,
  );
  const name = nameIn("Regelungstechnik und Mess Technik");
  expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
  expect(getComputedStyle(name)).toMatchObject({
    textOverflow: "ellipsis",
    overflowX: "hidden",
    overflowWrap: "normal",
  });
  expect(name.clientHeight).toBeGreaterThanOrEqual(64);
});

it("a word wider than its block ends in “…” under “Sonstige”, too", async () => {
  const word = "Ingenieurpädagogikseminar";
  await open([lesson(word, { days: ["2026-10-24"] })], TABLET);
  const drawn = () =>
    page.elementLocator(nameIn(word)).screenshot({ save: false });
  const withDots = await drawn();
  nameIn(word).style.textOverflow = "clip";
  expect(await drawn(), "without “…” it looks different").not.toBe(withDots);
});

describe("beside the notes' mark", () => {
  const TWO = [lesson("MA3"), lesson("PHY")];
  const notes = "@[MA3 SU] und @[PHY SU]";
  /** Where the letters stand, not their box */
  const lettersOf = (name: string) => {
    const range = document.createRange();
    range.selectNodeContents(nameIn(name));
    return range.getBoundingClientRect();
  };

  it("a short name stays whole in a narrow block", async () => {
    await openWhole(TWO, { ...TABLET, notes });
    for (const name of ["MA3", "PHY"]) {
      const { scrollWidth, clientWidth } = nameIn(name);
      expect(scrollWidth, name).toBeLessThanOrEqual(clientWidth);
      const mark = block(name).querySelector("svg")!.getBoundingClientRect();
      expect(lettersOf(name).right).toBeLessThanOrEqual(mark.left);
    }
  });

  it("the name stands in the middle where there is room", async () => {
    await openWhole(TWO, { notes });
    const { x, width } = block("MA3").getBoundingClientRect();
    const letters = lettersOf("MA3");
    expect(letters.x + letters.width / 2).toBeCloseTo(x + width / 2, 0);
  });
});

it("a block of several classes has the notes' mark if one of them does", async () => {
  const crowd = ["EINS", "ZWEI", "DREI", "VIER", "FUENF"].map((name) =>
    lesson(name),
  );
  await openWhole(crowd, { notes: "Blatt 3 @[FUENF SU]" });
  expect(block("VIER")).toBe(block("FUENF"));
  expect(block("FUENF").querySelector("svg")).not.toBeNull();
  expect(block("EINS").querySelector("svg")).toBeNull();
});

it.each([16, 24])(
  "with text of %i px the rooms of classes at once do not run into each other",
  async (size) => {
    document.documentElement.style.fontSize = `${size}px`;
    onTestFinished(() => {
      document.documentElement.style.removeProperty("font-size");
    });
    const names = ["MA3", "PHY", "ELT", "TM"];
    await open(names.map((name, i) => lesson(name, { room: `KA.10${i + 1}` })));
    const rooms = shownBlocks()
      .filter(({ meetings }) => meetings.length === 1)
      .map(({ meetings: [{ room, lesson }] }) => {
        const text = [
          ...block(lesson.name).querySelectorAll<HTMLElement>("span"),
        ].find((one) => !one.children.length && one.textContent === room)!;
        return text.getBoundingClientRect();
      })
      .toSorted((one, other) => one.x - other.x);
    expect(rooms.length).toBeGreaterThan(0);
    for (const [i, { x }] of rooms.entries())
      if (i) expect(x).toBeGreaterThanOrEqual(rooms[i - 1].right);
  },
);

it("with text of 24 px the times of a class under “Sonstige” are not cut off", async () => {
  document.documentElement.style.fontSize = "24px";
  onTestFinished(() => {
    document.documentElement.style.fontSize = "";
  });
  await open([lesson("BLOCK", { column: "other", times: "10:00-11:30" })], {
    width: 700,
    height: 900,
  });
  const { right } = document
    .querySelector("[data-grid]")!
    .getBoundingClientRect();
  const ends = [...block("BLOCK").querySelectorAll("*:not(.sr-only)")]
    .filter((one) => !one.children.length && /\d/.test(one.textContent))
    .map((one) => {
      const text = document.createRange();
      text.selectNodeContents(one);
      return text.getBoundingClientRect().right;
    });
  expect(ends).not.toEqual([]);
  expect(Math.max(...ends)).toBeLessThanOrEqual(right);
});
