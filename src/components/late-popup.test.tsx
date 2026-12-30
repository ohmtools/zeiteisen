import { render } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { hideMissed } from "./late-popup";
import { missPart } from "./testing";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const wait = (ms: number) => {
  vi.advanceTimersByTime(ms);
  flush();
};

function open() {
  const [isMissing, setMissing] = createSignal(true);
  const hide = vi.fn<() => void>();
  render(() => {
    hideMissed(isMissing, hide);
    return null;
  });
  flush();
  return { hide, come: () => (setMissing(false), flush()) };
}

test("what does not come is closed, also while other parts are missed again and again", () => {
  const { hide } = open();
  wait(5000);
  expect(hide).not.toHaveBeenCalled();
  for (const _ of Array(4)) {
    missPart();
    wait(200);
  }
  expect(hide).toHaveBeenCalledOnce();
});

test("what comes neither nor is missed, as the server holds it back, is closed after a while", () => {
  const { hide } = open();
  wait(14_000);
  expect(hide).not.toHaveBeenCalled();
  wait(2000);
  expect(hide).toHaveBeenCalledOnce();
});

test("what comes late, but comes, stays open", () => {
  const { hide, come } = open();
  wait(14_000);
  come();
  wait(20_000);
  expect(hide).not.toHaveBeenCalled();
});

test("what is still on its way when another part is missed stays open", () => {
  const { hide, come } = open();
  missPart();
  wait(200);
  come();
  wait(5000);
  expect(hide).not.toHaveBeenCalled();
});
