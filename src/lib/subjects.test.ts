import { expect, it } from "vitest";
import type { Overrides } from "@/lib/primitives/overrides";
import { subject, weekly } from "@/lib/primitives/fixtures.test-util";
import { classLabel, dayDateLabel, subjectName } from "@/lib/subjects";

const info = (code: string, en: string) => ({
  code,
  name: { de: en, en },
  sws: { lecture: 2, exercise: 0, laboratory: 0 },
  description: { de: "d", en: "d" },
  test: { de: "t", en: "t" },
});

const tables: Overrides["degrees"] = {
  BEI: { M1: info("M1", "Maths 1"), TEG: info("TEG", "Electrical Engineering") },
  XYZ: { M1: info("M1", "Materials 1"), "CSEC1/1": info("CSEC1/1", "Security") },
};

it("names a subject from the file its degreeProgram names only, codes differ between files", () => {
  expect(subjectName("M1", "BEI", tables)).toBe("Maths 1");
  expect(subjectName("m1", "XYZ", tables)).toBe("Materials 1");
  expect(subjectName("CSEC1/1", "BEI", tables)).toBe("CSEC1 / 1");
});

it("shows the code without a degreeProgram or its file", () => {
  expect(subjectName("M1", undefined, tables)).toBe("M1");
  expect(subjectName("M1", "gone", tables)).toBe("M1");
});

it("keeps the slash fallback within the one file", () => {
  expect(subjectName("TEG/B", "BEI", tables)).toBe("Electrical Engineering / B");
  expect(subjectName("CSEC1/1", "XYZ", tables)).toBe("Security");
});

it("keeps a trailing slash as it is", () => {
  expect(subjectName("TEG/", "BEI", tables)).toBe("TEG/");
});

it("names a weekend date by its own day, not the grid's column for the rest", () => {
  expect(dayDateLabel("2026-10-31")).toBe("Sat 10/31");
  expect(dayDateLabel("2026-10-26")).toBe("Mon 10/26");
});

it("tells apart a class listed twice under one ID by its slot", () => {
  const [monday, tuesday] = (["monday", "tuesday"] as const).map((day) =>
    classLabel(subject("ELK1", { repeat: weekly(day) })),
  );
  expect(monday).not.toBe(tuesday);
});
