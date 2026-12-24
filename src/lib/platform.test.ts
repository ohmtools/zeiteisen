import { expect, it } from "vitest";
import { isIosBrowserTab } from "@/lib/platform";

const MAC = {
  userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
  platform: "MacIntel",
  maxTouchPoints: 0,
};
const IPAD = { ...MAC, maxTouchPoints: 5 };
const IPHONE = {
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15",
  platform: "iPhone",
  maxTouchPoints: 5,
};

it("knows Safari on an iPhone, and on an iPad although it says it is a Mac", () => {
  expect(isIosBrowserTab(IPHONE, false)).toBe(true);
  expect(isIosBrowserTab(IPAD, false)).toBe(true);
  expect(isIosBrowserTab(MAC, false)).toBe(false);
});

it("leaves out the app on the home screen", () => {
  expect(isIosBrowserTab(IPHONE, true)).toBe(false);
  expect(isIosBrowserTab({ ...IPHONE, standalone: true }, false)).toBe(false);
});
