import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { reference } from "../../../test/reference";
import type { CatalogMode } from "~/lib/model/catalog";
import { createReadings } from "./moments";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Readings that end when the test says so, and when each began, in seconds */
function started(isWanted: () => boolean = () => true) {
  const began: number[] = [];
  const start = Date.now();
  let end = (_hasCome?: boolean) => {};
  const isCurrent: (() => boolean)[] = [];
  const readings = createReadings({
    isWanted,
    read(mayGoOn) {
      began.push((Date.now() - start) / 1000);
      isCurrent.push(mayGoOn);
      return new Promise((done) => (end = (hasCome = true) => done(hasCome)));
    },
  });
  return {
    readings,
    began,
    isCurrent,
    end: (hasCome?: boolean) => end(hasCome),
  };
}

type Event = "answer" | "visible" | "timer" | "online" | "dialog" | "setting";

it.each(
  reference<
    { mode: CatalogMode; events: { seconds: number; event: Event }[] },
    number[]
  >("data-catalog-moments").cases,
)("$name", async ({ given, expected }) => {
  const { readings, began, end } = started(() => given.mode !== "ignore");
  const happens: Record<Event, () => void> = {
    answer: () => end(),
    visible: readings.remind,
    timer: readings.remind,
    online: readings.reconnect,
    dialog: readings.ask,
    setting: readings.beginAnew,
  };
  readings.beginAnew();
  let now = 0;
  for (const { seconds, event } of given.events) {
    await vi.advanceTimersByTimeAsync((seconds - now) * 1000);
    now = seconds;
    happens[event]();
    await vi.advanceTimersByTimeAsync(0);
  }
  expect(began).toEqual(expected);
});

it("a reading knows when another one has taken its place", () => {
  const { readings, isCurrent } = started();
  readings.beginAnew();
  expect(isCurrent[0]()).toBe(true);
  readings.beginAnew();
  expect(isCurrent.map((one) => one())).toEqual([false, true]);
});

it("a reading that is not wanted any more counts for nothing", () => {
  let isWanted = true;
  const { readings, began, isCurrent } = started(() => isWanted);
  readings.beginAnew();
  isWanted = false;
  expect(isCurrent[0]()).toBe(false);
  readings.beginAnew();
  isWanted = true;
  expect(isCurrent[0]()).toBe(false);
  readings.ask();
  expect(began).toHaveLength(2);
});

it("a clock that is set back does not stop the reminders", async () => {
  const { readings, began, end } = started();
  readings.beginAnew();
  end();
  await vi.advanceTimersByTimeAsync(0);
  vi.setSystemTime(Date.now() - 3_600_000);
  readings.remind();
  expect(began).toHaveLength(2);
});

it.each([
  ["is lost with the connection", false, 2],
  ["comes all the same", true, 1],
])(
  "back online while a reading is under way that %s",
  async (_, hasCome, times) => {
    const { readings, began, end } = started();
    readings.beginAnew();
    readings.reconnect();
    expect(began).toHaveLength(1);
    end(hasCome);
    await vi.advanceTimersByTimeAsync(0);
    expect(began).toHaveLength(times);
    end(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(began, "once").toHaveLength(times);
  },
);
