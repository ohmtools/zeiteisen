import { afterEach, expect, test, vi } from "vitest";
import { debugReport } from "@/lib/debug";
import { profile, subject, timetable } from "@/lib/primitives/fixtures.test-util";
import { saveNotes, saveProfiles } from "@/lib/primitives/storage";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

test("the report counts, but holds no name and no notes, and survives a part that fails", async () => {
  vi.stubGlobal("__APP_VERSION__", "1.2.3");
  vi.stubGlobal("window", {
    matchMedia: () => {
      throw new Error("no media queries");
    },
  });
  saveProfiles([profile("Secret plan", [timetable("Secret file", [subject("Secret class")])])]);
  saveNotes("Secret note");
  const report = await debugReport();
  expect(report).toContain("version: 1.2.3");
  expect(report).toContain("failed: no media queries");
  expect(report).toContain("active profile: 1 timetables, 1 subjects, 1 enabled");
  expect(report).not.toContain("Secret");
});
