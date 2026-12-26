import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import type { Group } from "~/lib/model/groups";
import { lessonIn } from "~/lib/model/stored.testing";
import type { Profile } from "~/lib/model/profile";

import type { Some } from "./app";
import { createPicks } from "./picks";

const lessonOf = (group?: Group) =>
  lessonIn({
    repeat: {
      type: "A",
      day: "monday",
      startTime: { hour: 8, minute: 0 },
      endTime: { hour: 9, minute: 30 },
    },
    name: "MA3",
    kind: ["Ue"],
    ...(group && { group }),
  });
const FIRST = { category: 2, index: 1 };
const profileWith = (timetable: string, group?: Group): Profile => ({
  name: "Plan A",
  isLocked: false,
  timetables: [
    {
      name: timetable,
      origin: { kind: "local" },
      rejected: [],
      entries: [{ lesson: lessonOf(group), isOn: true }],
    },
  ],
});

let dispose = () => {};
beforeEach(async () => {
  vi.useFakeTimers();
  await page.viewport(1440, 900);
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

function start() {
  const [profile, setProfile] = createSignal(profileWith("A", FIRST));
  const [isOpen, setOpen] = createSignal(true);
  let some: Some | undefined;
  const picks = createRoot((end) => {
    dispose = end;
    return createPicks({
      profiles: { open: profile, change: () => true },
      open: {
        panels: { isOpen, show: () => void setOpen(true) },
      } as unknown as Parameters<typeof createPicks>[0]["open"],
      dim: (next) => void (some = next),
    });
  });
  flush();
  /** Of a class in 2.1, one in 2.2 and one of another timetable */
  const dimmed = () => {
    flush();
    return [
      { timetable: "A", lesson: lessonOf(FIRST) },
      { timetable: "A", lesson: lessonOf({ category: 2, index: 2 }) },
      { timetable: "B", lesson: lessonOf(FIRST) },
    ].map((one) => some?.(one as Parameters<Some>[0]) ?? false);
  };
  return { picks, setProfile, setOpen, dimmed };
}

const NONE = [false, false, false];

it("a category is closed for good once the open profile has none like it", () => {
  const { picks, setProfile } = start();
  const place = { timetable: "A", size: 2 };
  picks.openCategory(place);
  flush();
  setProfile(profileWith("A", { category: 2, index: 2 }));
  flush();
  expect(picks.category()).toEqual(place);
  setProfile(profileWith("B", FIRST));
  flush();
  setProfile(profileWith("A", FIRST));
  flush();
  expect(picks.category()).toBeUndefined();
});

it("the classes of a group stand out, else those of the open category", () => {
  const { picks, setOpen, dimmed } = start();
  expect(dimmed()).toEqual(NONE);
  picks.openCategory({ timetable: "A", size: 2 });
  expect(dimmed()).toEqual([false, false, true]);
  picks.point({ timetable: "A", group: FIRST });
  expect(dimmed()).toEqual([false, true, true]);
  picks.point(undefined);
  expect(dimmed()).toEqual([false, false, true]);
  picks.closeCategory();
  expect(dimmed()).toEqual(NONE);

  picks.openCategory({ timetable: "A", size: 2 });
  picks.point({ timetable: "A", group: FIRST });
  flush();
  setOpen(false);
  expect(dimmed()).toEqual(NONE);
  setOpen(true);
  expect(dimmed()).toEqual(NONE);
});

it("nothing in the grid changes where the panel covers it", async () => {
  await page.viewport(834, 1194);
  const { picks, dimmed } = start();
  picks.point({ timetable: "A", group: FIRST });
  expect(dimmed()).toEqual(NONE);
});

it("shows a group where it is in sight, for a moment", () => {
  const { picks, setOpen } = start();
  const place = { timetable: "A", group: FIRST };
  picks.openCategory({ timetable: "A", size: 2 });
  flush();
  picks.show(place);
  flush();
  expect(picks.category()).toBeDefined();
  expect(picks.shown()).toEqual({ ...place, isAtOnce: false });
  vi.advanceTimersByTime(1600);
  flush();
  expect(picks.shown()).toBeUndefined();

  // The view of the classes without a group has no cell.
  picks.show({ timetable: "A", group: undefined });
  flush();
  expect(picks.category()).toBeUndefined();
  expect(picks.shown()?.isAtOnce).toBe(true);
  setOpen(false);
  flush();
  picks.show(place);
  flush();
  expect(picks.shown()?.isAtOnce).toBe(true);
});
