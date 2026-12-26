import { flush } from "solid-js";
import { describe, expect, it } from "vitest";

import { frames, onWednesday } from "~/components/testing";
import { lesson } from "~/lib/model/testing";
import { block, expectWhole, open, openWhole, seenIn } from "./testing";

onWednesday();

/** A tablet: two classes at once leave each of them about 50 px. */
const TABLET = { width: 834, height: 1194 };

const inGeneral = async (...given: Parameters<typeof open>) => {
  const app = await open(...given);
  app.plan.goTo({ view: "general" });
  flush();
  for (const slide of document.getAnimations()) slide.finish();
  await frames();
  return app;
};

describe("a block with one line left under the group", () => {
  const LOW = { room: "KA.101", rhythm: "G", times: "08:00-08:45" } as const;

  it("says the rhythm and the room in it where it is wide enough", async () => {
    await inGeneral([lesson("ELT", LOW)], { height: 640 });
    const rhythm = await expectWhole("ELT", "gerade KW");
    const room = await expectWhole("ELT", "KA.101");
    expect(room.y).toBeCloseTo(rhythm.y, -0.5);
    expect(room.x).toBeGreaterThan(rhythm.right);
  });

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
  const name = block("Regelungstechnik und Mess Technik").firstElementChild!;
  expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
  expect(getComputedStyle(name)).toMatchObject({
    textOverflow: "ellipsis",
    overflowX: "hidden",
    overflowWrap: "normal",
  });
  expect(name.clientHeight).toBeGreaterThanOrEqual(64);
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
