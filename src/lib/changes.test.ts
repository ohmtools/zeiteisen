import { describe, expect, it } from "vitest";
import { m } from "@/i18n";
import { changeLines, classHead } from "@/lib/changes";
import { diffSubjects } from "@/lib/primitives/diff";
import { dated, subject, weekly } from "@/lib/primitives/fixtures.test-util";
import type { Subject } from "@/lib/primitives/subject";
import { dayName } from "@/lib/subjects";

const linesOf = (before: Partial<Subject>, after: Partial<Subject>) => {
  const { changed } = diffSubjects([subject("MA3", before)], [subject("MA3", after)]);
  return changed.flatMap(changeLines);
};

it("a changed class is named with its kinds and group", () => {
  expect(classHead(subject("MA3", { kind: ["SU", "Ue"] }))).toBe("MA3 · SU, Ue");
  expect(classHead(subject("MA3", { group: { category: 2, index: 1 } }))).toBe("MA3 · SU · 2.1");
});

describe("changeLines", () => {
  it("says what moved, from where to where", () => {
    const late = { startTime: { hour: 14, minute: 0 }, endTime: { hour: 15, minute: 30 } };
    expect(
      linesOf(
        { repeat: weekly("monday", "A", { location: "KA.101" }) },
        { repeat: weekly("friday", "G", { ...late, professor: "Koch" }) },
      ),
    ).toEqual([
      m.update_change_repeat({ from: m.repeat_weekly(), to: m.repeat_even() }),
      m.update_change_day({ from: dayName("monday"), to: dayName("friday") }),
      m.update_change_time({ from: "08:00–09:30", to: "14:00–15:30" }),
      m.update_change_location({ from: "KA.101", to: "–" }),
      m.update_change_professor({ from: "–", to: "Koch" }),
    ]);
  });

  it("says the kind of repeat alone where weekly classes become dates", () => {
    expect(linesOf({}, { repeat: dated("2026-10-24") })).toEqual([
      m.update_change_repeat({ from: m.repeat_weekly(), to: m.repeat_dates() }),
    ]);
  });

  it("names dates, note, demand and degree program", () => {
    expect(
      linesOf(
        { repeat: dated("2026-10-24") },
        { repeat: dated("2026-10-31"), note: "Hall", onDemand: true, degreeProgram: "B-EI" },
      ),
    ).toEqual([
      m.update_change_dates(),
      m.update_change_note(),
      m.update_change_on_demand(),
      m.update_change_degree({ from: "–", to: "B-EI" }),
    ]);
  });
});
