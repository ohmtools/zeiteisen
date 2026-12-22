import { afterEach, expect, test, vi } from "vitest";
import { changeLocale } from "@/i18n";

const { setLocale } = vi.hoisted(() => ({ setLocale: vi.fn() }));
vi.mock("@paraglide/runtime.js", async (original) => ({
  ...(await original<typeof import("@paraglide/runtime.js")>()),
  setLocale,
}));

afterEach(() => {
  vi.restoreAllMocks();
  setLocale.mockClear();
});

test("a language the browser refuses to keep does not reload the page, unsaved data would go", () => {
  vi.spyOn(localStorage, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(changeLocale("en")).toBe(false);
  expect(setLocale).not.toHaveBeenCalled();
});

test("a language the browser keeps is switched to", () => {
  expect(changeLocale("en")).toBe(true);
  expect(setLocale).toHaveBeenCalledWith("en");
});
