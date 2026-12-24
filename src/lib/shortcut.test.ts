import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { isNotesShortcut } from "@/lib/shortcut";

class FakeElement extends EventTarget {
  isContentEditable = false;
  within: string;
  constructor(within: string) {
    super();
    this.within = within;
  }
  closest(selector: string) {
    return selector.split(", ").includes(this.within) ? this : null;
  }
}

beforeEach(() => vi.stubGlobal("HTMLElement", FakeElement));
afterEach(() => vi.unstubAllGlobals());

const pressed = (patch: Partial<KeyboardEvent>, target: EventTarget | null = null) =>
  isNotesShortcut({ key: "n", target, ...patch } as KeyboardEvent);

it("is N alone, with or without Shift", () => {
  expect(pressed({})).toBe(true);
  expect(pressed({ key: "N", shiftKey: true })).toBe(true);
  expect(pressed({ key: "m" })).toBe(false);
  expect(pressed({ ctrlKey: true })).toBe(false);
  expect(pressed({ metaKey: true })).toBe(false);
  expect(pressed({ altKey: true })).toBe(false);
});

it("is no key held down, composed or used already", () => {
  expect(pressed({ repeat: true })).toBe(false);
  expect(pressed({ isComposing: true })).toBe(false);
  expect(pressed({ defaultPrevented: true })).toBe(false);
});

it("is a letter where one can be typed or a popup is open", () => {
  expect(pressed({}, new FakeElement("main"))).toBe(true);
  expect(pressed({}, new FakeElement("input"))).toBe(false);
  expect(pressed({}, new FakeElement("textarea"))).toBe(false);
  expect(pressed({}, new FakeElement("[role=dialog]"))).toBe(false);
  const editable = new FakeElement("main");
  editable.isContentEditable = true;
  expect(pressed({}, editable)).toBe(false);
});
