import { createEffect, createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createClock } from "./clock";

const START = new Date(2026, 9, 24, 23, 58, 30);
let dispose = () => {};

beforeEach(() => void vi.useFakeTimers({ now: START }));
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

function open() {
  const said: string[] = [];
  createRoot((end) => {
    dispose = end;
    const now = createClock();
    createEffect(
      now,
      ({ day, minutes }) => void said.push(`${day} ${minutes}`),
    );
  });
  flush();
  return said;
}

const wait = (ms: number) => {
  vi.advanceTimersByTime(ms);
  flush();
};

it("goes on with the minute, not a minute after the start", () => {
  const said = open();
  wait(29_999);
  expect(said).toEqual(["2026-10-24 1438"]);
  wait(1);
  expect(said).toEqual(["2026-10-24 1438", "2026-10-24 1439"]);
  wait(60_000);
  expect(said).toHaveLength(3);
  expect(said.at(-1)).toBe("2026-10-25 0");
});

it.each([
  ["visibilitychange", () => document],
  ["pageshow", () => window],
] as const)("knows the time at once after %s", (event, target) => {
  const said = open();
  // As if the timers had slept
  vi.setSystemTime(new Date(2026, 9, 25, 7, 30, 10));
  target().dispatchEvent(new Event(event));
  flush();
  expect(said).toEqual(["2026-10-24 1438", "2026-10-25 450"]);
  target().dispatchEvent(new Event(event));
  flush();
  expect(said).toHaveLength(2);
  wait(50_000);
  expect(said.at(-1)).toBe("2026-10-25 451");
});
