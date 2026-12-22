import { expect, it, vi } from "vitest";
import { keepInputMethodKeys } from "@/lib/ime";

function reachesTheApp(key: string, keyCode: number, isComposing: boolean): boolean {
  const page = new EventTarget();
  keepInputMethodKeys(page);
  const event = Object.assign(new Event("keydown", { cancelable: true }), {
    key,
    keyCode,
    isComposing,
  });
  const stop = vi.spyOn(event, "stopPropagation");
  page.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
  return stop.mock.calls.length === 0;
}

it("keeps the Enter and Esc an input method takes from the app", () => {
  expect(reachesTheApp("Enter", 229, true)).toBe(false);
  expect(reachesTheApp("Escape", 229, true)).toBe(false);
});

it("keeps Safari's, sent once the composition has ended", () => {
  expect(reachesTheApp("Enter", 229, false)).toBe(false);
});

it("lets the Enter of a phone's keyboard through, whose word still counts as composing", () => {
  expect(reachesTheApp("Enter", 13, true)).toBe(true);
});

it("lets every other key through", () => {
  expect(reachesTheApp("Enter", 13, false)).toBe(true);
  expect(reachesTheApp("Escape", 27, false)).toBe(true);
});
