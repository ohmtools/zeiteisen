import { expect, it } from "vitest";
import { subject, weekly } from "@/lib/primitives/fixtures.test-util";
import type { Overrides } from "@/lib/primitives/overrides";
import { classLabel, isClassDate, subjectName } from "@/lib/subjects";

const info = (code: string, en: string) => ({
  code,
  name: { de: en, en },
  sws: { lecture: 2, exercise: 0, laboratory: 0 },
  description: { de: "d", en: "d" },
  test: { de: "t", en: "t" },
});

// The same code means something else in each file: nothing is merged.
const tables: Overrides["degrees"] = {
  BEI: { M1: info("M1", "Maths 1"), TEG: info("TEG", "Electrical Engineering") },
  XYZ: { M1: info("M1", "Materials 1"), "CSEC1/1": info("CSEC1/1", "Security") },
};

it("names a subject from the file its degreeProgram names only", () => {
  expect(subjectName("M1", "BEI", tables)).toBe("Maths 1");
  expect(subjectName("m1", "XYZ", tables)).toBe("Materials 1");
  // Not in that file, even though another file knows it.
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

it("tells a date a class can have from one with a mistyped year", () => {
  for (const date of ["2000-01-01", "2026-02-13", "2099-12-31"]) {
    expect(isClassDate(date)).toBe(true);
  }
  for (const date of ["", "0026-02-13", "1999-12-31", "2100-01-01", "12026-02-13", "2026-02-30"]) {
    expect(isClassDate(date)).toBe(false);
  }
});

it("names the rhythm of a class in the update dialog's diff", () => {
  const lab = (type: "A" | "G1" | "G2") =>
    classLabel(subject("LAB", { repeat: weekly("monday", type) }));
  expect(lab("A")).toBe("LAB:SU · Mon 08:00–09:30");
  expect(lab("G1")).toBe("LAB:SU · Mon 08:00–09:30 · G1");
  expect(lab("G2")).toBe("LAB:SU · Mon 08:00–09:30 · G2");
});
