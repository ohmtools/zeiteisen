import { render } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { hideMissed } from "./late-popup";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const miss = () => {
  const payload = new TypeError("no /a.js");
  dispatchEvent(Object.assign(new Event("vite:preloadError"), { payload }));
  flush();
};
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
    miss();
    wait(200);
  }
  expect(hide).toHaveBeenCalledOnce();
});

test("what is still on its way when another part is missed stays open", () => {
  const { hide, come } = open();
  miss();
  wait(200);
  come();
  wait(5000);
  expect(hide).not.toHaveBeenCalled();
});
