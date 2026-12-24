import { expect, it } from "vitest";
import type { Overrides } from "@/lib/primitives/overrides";
import { subject, weekly } from "@/lib/primitives/fixtures.test-util";
import {
  classLabel,
  dayDateLabel,
  firstPart,
  isClassDate,
  programIn,
  subjectName,
} from "@/lib/subjects";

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

it("finds the file in any case, an own one keeps the name it was loaded under", () => {
  expect(subjectName("M1", "bei", tables)).toBe("Maths 1");
  expect(subjectName("M1", "b-ei", { "B-EI": tables.BEI, "b-ei": tables.XYZ })).toBe("Materials 1");
  expect(programIn(tables, "bei")).toBe("BEI");
  expect(programIn(tables, "gone")).toBeUndefined();
  expect(programIn(tables, undefined)).toBeUndefined();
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

it("names the first of several dates by the clock, though they are stored in the hash's order", () => {
  const slot = (date: string, start: [number, number], end: [number, number]) => ({
    professor: "",
    location: "",
    date,
    startTime: { hour: start[0], minute: start[1] },
    endTime: { hour: end[0], minute: end[1] },
  });
  const block = subject("BLOCK", {
    repeat: {
      type: "I",
      dates: [
        slot("2026-12-22", [8, 0], [9, 30]),
        slot("2026-12-21", [9, 45], [11, 15]),
        slot("2026-12-21", [8, 0], [9, 30]),
      ],
    },
  });
  expect(classLabel(block)).toBe("BLOCK:SU · 3 dates from Mon, 12/21 08:00–09:30");
});

it("names the rhythm of a class in the update dialog's diff", () => {
  const lab = (type: "A" | "G1" | "G2") =>
    classLabel(subject("LAB", { repeat: weekly("monday", type) }));
  expect(lab("A")).toBe("LAB:SU · Mon 08:00–09:30");
  expect(lab("G1")).toBe("LAB:SU · Mon 08:00–09:30 · G1");
  expect(lab("G2")).toBe("LAB:SU · Mon 08:00–09:30 · G2");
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

it("takes a name apart where a browser may first wrap it", () => {
  expect(firstPart("Höhere Mathematik 2")).toBe("Höhere");
  expect(firstPart("Mess-Regelungstechnik 2")).toBe("Mess-");
  expect(firstPart("Hardware–Software Codesign")).toBe("Hardware–");
  expect(firstPart("MA3")).toBeNull();
});
