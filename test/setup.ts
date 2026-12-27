import "../src/App.css";
import "@solidjs/diagnostics/vitest";
import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, expect, vi } from "vitest";

// Solid reports reactivity mistakes on the console: they fail the test.
const said: string[] = [];
// UI SDK looks a second after the first toast, which may be between two tests.
const BETWEEN_TESTS = "A toaster opened, but no host renders it";

beforeEach(() => {
  said.length = 0;
  for (const level of ["warn", "error"] as const)
    vi.spyOn(console, level).mockImplementation((...parts) => {
      const text = parts.join(" ");
      if (!text.includes(BETWEEN_TESTS)) said.push(text);
    });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  expect(said, "console.warn and console.error").toEqual([]);
});
