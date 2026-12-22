import { afterEach, expect, test, vi } from "vitest";
import { changeLocale } from "@/i18n";

const { setLocale } = vi.hoisted(() => ({ setLocale: vi.fn() }));
vi.mock("@paraglide/runtime.js", async (original) => ({
  ...(await original<typeof import("@paraglide/runtime.js")>()),
  setLocale,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setLocale.mockClear();
});

// Paraglide keeps the language in a cookie or in `localStorage`, depending on
// what compiled it last (`src/NOTES.md`).
test("a language only detected is not stored, the page follows the browser on every visit", async () => {
  const page = { cookie: "" };
  vi.stubGlobal("window", { location: { href: "http://localhost/" } });
  vi.stubGlobal("document", page);
  const store = vi.spyOn(localStorage, "setItem");
  // The mock's copy never sees `overwriteGetLocale`.
  vi.doUnmock("@paraglide/runtime.js");
  vi.resetModules();
  const { getLocale } = await import("@/i18n");
  expect(["en", "de"]).toContain(getLocale());
  expect(page.cookie).toBe("");
  expect(store).not.toHaveBeenCalled();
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
