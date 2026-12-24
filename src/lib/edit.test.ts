import { describe, expect, it } from "vitest";
import { m } from "@/i18n";
import { dated, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import { subjectSchema } from "@/lib/primitives/subject";
import {
  checkDraft,
  draftOf,
  hasOwnEnd,
  isStillThere,
  nextDate,
  orderedKinds,
  problemText,
  programsToPick,
  quoteProblemText,
  subjectOfDraft,
  suggestionsFor,
  withDates,
  withStart,
} from "@/lib/edit";

describe("draft round trip", () => {
  it("gives back the very subject it was made from", () => {
    const weeklyOne = subject("M1", {
      group: { category: 2, index: 1 },
      degreeProgram: "ee/BEI.json",
      note: "bring a laptop",
      repeat: weekly("tuesday", "G", { professor: "Koch", location: "WE.107" }),
    });
    const datedOne = subject("PH", { repeat: dated("2026-10-12", "2026-10-05") });
    for (const one of [weeklyOne, datedOne]) {
      const result = subjectOfDraft(draftOf(one));
      expect(result.problems).toEqual([]);
      expect("subject" in result && result.subject).toEqual(
        one.repeat.type === "I" ? { ...one, repeat: dated("2026-10-05", "2026-10-12") } : one,
      );
    }
  });

  it("holds a kind a file lists twice only once", () => {
    expect(draftOf(subject("M1", { kind: ["SU", "Ue", "SU"] })).kinds).toEqual(["SU", "Ue"]);
  });

  it("puts a kind switched off and on again back in its stored place", () => {
    expect(orderedKinds(["Ue", "SU"], ["SU", "Ue"])).toEqual(["SU", "Ue"]);
    expect(orderedKinds(["SU", "Ue"], ["Ue", "SU"])).toEqual(["Ue", "SU"]);
    expect(orderedKinds(["SU", "Pr", "Ue"], ["Ue", "SU"])).toEqual(["Ue", "SU", "Pr"]);
    expect(orderedKinds(["Pr", "SU"])).toEqual(["SU", "Pr"]);
  });

  it("leaves out an empty group and note instead of storing undefined", () => {
    const draft = {
      ...draftOf(),
      name: "M1",
      slot: { ...draftOf().slot, start: "8:00", end: "9:30" },
    };
    const result = subjectOfDraft(draft);
    expect("subject" in result && Object.keys(result.subject).sort()).toEqual(
      ["kind", "name", "onDemand", "repeat"].sort(),
    );
  });

  it("names every broken field", () => {
    const draft = {
      ...draftOf(),
      kinds: [],
      group: "2.3",
      slot: { professor: "", location: "", start: "10:00", end: "09:00" },
    };
    expect(subjectOfDraft(draft).problems).toEqual(["name", "kinds", "group", "time"]);
    expect(subjectOfDraft({ ...draftOf(), name: "M1", type: "I" }).problems).toEqual(["dates"]);
  });

  it("refuses a date typed without its full year", () => {
    const slot = { professor: "", location: "", start: "08:00", end: "09:30" };
    const on = (date: string) =>
      subjectOfDraft({ ...draftOf(), name: "M1", type: "I", dates: [{ ...slot, date }] }).problems;
    expect(on("2026-02-13")).toEqual([]);
    for (const date of ["", "0026-02-13", "9999-01-01", "12026-02-13"]) {
      expect(on(date)).toEqual(["date"]);
    }
  });

  it("refuses a text the hash could not tell apart, wherever it is typed", () => {
    const slot = { professor: "", location: "", start: "08:00", end: "09:30" };
    const draft = { ...draftOf(), name: "M1", slot };
    expect(subjectOfDraft(draft).problems).toEqual([]);
    expect(subjectOfDraft({ ...draft, name: "M1',x" }).problems).toEqual(["quote"]);
    expect(subjectOfDraft({ ...draft, note: "a']" }).problems).toEqual(["quote"]);
    expect(subjectOfDraft({ ...draft, slot: { ...slot, professor: "O'}" } }).problems).toEqual([
      "quote",
    ]);
    expect(
      subjectOfDraft({
        ...draft,
        type: "I",
        dates: [{ ...slot, date: "2026-10-05", location: "WE',1" }],
      }).problems,
    ).toEqual(["quote"]);
    expect(subjectOfDraft({ ...draft, slot: { ...slot, professor: "O'Neill" } }).problems).toEqual(
      [],
    );
  });
});

describe("dates", () => {
  const base = draftOf(subject("PH", { repeat: dated("2026-10-05") }));

  it("repeats the last date a week later", () => {
    expect(nextDate(base, new Date(2026, 0, 1)).date).toBe("2026-10-12");
    expect(nextDate({ ...base, dates: [] }, new Date(2026, 0, 1)).date).toBe("2026-01-01");
  });

  it("starts over from today after a date without its full year", () => {
    const typo = { ...base, dates: [{ ...base.dates[0], date: "0026-02-13" }] };
    expect(nextDate(typo, new Date(2026, 0, 1)).date).toBe("2026-01-08");
  });

  it("lists a day's slots by the clock, though they are stored in the hash's order", () => {
    const at = (hour: number, minute: number, end: [number, number]) => ({
      professor: "",
      location: "",
      date: "2026-10-24",
      startTime: { hour, minute },
      endTime: { hour: end[0], minute: end[1] },
    });
    const block = subjectSchema.parse(
      subject("BS", {
        repeat: { type: "I", dates: [at(8, 0, [9, 30]), at(9, 45, [11, 15]), at(14, 0, [15, 30])] },
      }),
    );
    const draft = draftOf(block);
    expect(draft.dates.map((one) => one.start)).toEqual(["08:00", "09:45", "14:00"]);
    expect(nextDate(draft, new Date(2026, 0, 1))).toMatchObject({
      date: "2026-10-31",
      start: "14:00",
    });
    expect(subjectOfDraft(draft)).toEqual({ subject: block, problems: [] });
  });

  it("keeps a picked date's own time and gives new ones the last date's", () => {
    const own = { ...base, dates: [{ ...base.dates[0], start: "10:00", end: "11:00" }] };
    const dates = withDates(own, [new Date(2026, 9, 19), new Date(2026, 9, 5)]);
    expect(dates.map((one) => [one.date, one.start])).toEqual([
      ["2026-10-05", "10:00"],
      ["2026-10-19", "10:00"],
    ]);
  });

  it("keeps every slot of a date listed twice", () => {
    const block = {
      ...base,
      dates: [base.dates[0], { ...base.dates[0], start: "10:00", end: "11:30" }],
    };
    const dates = withDates(block, [new Date(2026, 9, 5), new Date(2026, 9, 12)]);
    expect(dates.map((one) => [one.date, one.start])).toEqual([
      ["2026-10-05", "08:00"],
      ["2026-10-05", "10:00"],
      ["2026-10-12", "10:00"],
    ]);
  });

  it("keeps a date the calendar cannot show, for the user to correct", () => {
    const mistyped = { ...base.dates[0], date: "0026-02-13", location: "WE.101" };
    const emptied = { ...base.dates[0], date: "" };
    const dates = withDates({ ...base, dates: [mistyped, emptied, base.dates[0]] }, [
      new Date(2026, 9, 12),
    ]);
    expect(dates.map((one) => one.date)).toEqual(["0026-02-13", "2026-10-12"]);
    expect(dates[0]).toEqual(mistyped);
  });
});

describe("suggestionsFor", () => {
  it("lists what the device knows, the subject's own rooms first", () => {
    const many = [
      subject("M1", { repeat: weekly("monday", "A", { location: "KA.1" }) }),
      subject("PH", { repeat: weekly("monday", "A", { location: "WE.1" }) }),
      subject("PH", { repeat: weekly("tuesday", "A", { location: "WE.1" }) }),
    ];
    const found = suggestionsFor([timetable("BEI3", many)], { name: "M1", kinds: ["SU"] });
    expect(found.names).toEqual(["PH", "M1"]);
    expect(found.locations).toEqual(["KA.1", "WE.1"]);
  });

  it("always offers the university's blocks, used on the device or not", () => {
    const found = suggestionsFor([], { name: "M1", kinds: ["SU"] });
    expect(found.slots.map((one) => one.start + "-" + one.end)).toEqual([
      "08:00-09:30",
      "09:45-11:15",
      "11:30-13:00",
      "14:00-15:30",
      "15:45-17:15",
      "17:30-19:00",
    ]);
  });

  it("offers the degree file's codes as written, none known in another case", () => {
    const known = [timetable("BEI3", [subject("TuS")])];
    const names = (codes: string[]) =>
      suggestionsFor(known, { name: "", kinds: ["SU"] }, codes).names;
    expect(names(["TuS", "WiMa"])).toEqual(["TuS", "WiMa"]);
    expect(names(["TUS"])).toEqual(["TuS"]);
  });
});

describe("checkDraft", () => {
  const spaced = subject("M1 ", { note: "bring a laptop " });
  const { subjects } = timetable("BEI3", [subject("M1"), spaced, subject("PH")]);
  const draftAt = (index: number) => draftOf(subjects.getSubject(index));

  it("takes a class for unchanged also where only the draft's trimming differs", () => {
    expect(checkDraft(draftAt(0), subjects, 0).unchanged).toBe(true);
    expect(checkDraft(draftAt(1), subjects, 1)).toMatchObject({
      subject: { name: "M1", note: "bring a laptop" },
      unchanged: true,
      duplicate: false,
    });
    expect(checkDraft({ ...draftAt(1), note: "" }, subjects, 1).unchanged).toBe(false);
  });

  it("finds the class twice in the timetable, but not an unchanged copy", () => {
    expect(checkDraft(draftAt(0), subjects, null)).toMatchObject({
      unchanged: false,
      duplicate: true,
    });
    expect(checkDraft({ ...draftAt(2), name: "M1" }, subjects, 2).duplicate).toBe(true);
    const twice = subjects.withAdded(subject("PH"), { enabled: true });
    expect(checkDraft(draftAt(2), twice, 2).duplicate).toBe(false);
  });

  it("has no class while there are problems", () => {
    expect(checkDraft(draftOf(), subjects, null)).toEqual({
      subject: null,
      problems: ["name", "time"],
      unchanged: false,
      duplicate: false,
    });
  });
});

describe("the texts of the problems", () => {
  it("are shown at their own field only", () => {
    const problems = new Set(["name", "quote"] as const);
    expect(problemText(problems, "name")).toBe(m.subject_error_name());
    expect(problemText(problems, "group")).toBeNull();
    expect(quoteProblemText(problems, "it's fine")).toBeNull();
    expect(quoteProblemText(problems, "X', ")).toBe(m.subject_error_quote());
    expect(quoteProblemText(new Set(), "X',")).toBeNull();
  });
});

describe("isStillThere", () => {
  const { subjects } = timetable("BEI3", [subject("M1"), subject("PH")]);

  it("asks for the very class at its index", () => {
    expect(isStillThere(subjects, 1, subject("PH"))).toBe(true);
    expect(isStillThere(subjects.withRemoved(0), 1, subject("PH"))).toBe(false);
    expect(isStillThere(subjects.withRemoved(0), 0, subject("M1"))).toBe(false);
  });

  it("asks only for the timetable where one is added", () => {
    expect(isStillThere(subjects, null, null)).toBe(true);
    expect(isStillThere(undefined, null, null)).toBe(false);
  });
});

it("a class's own degree program stays to be picked without its file", () => {
  expect(programsToPick(["B-ME", "B-EI"], "B-ABC")).toEqual(["B-ABC", "B-EI", "B-ME"]);
  expect(programsToPick(["B-ME", "B-EI"], "B-EI")).toEqual(["B-EI", "B-ME"]);
  expect(programsToPick([], "")).toEqual([]);
});

describe("the end of a class", () => {
  const usual = suggestionsFor([], { name: "", kinds: [] });
  const slot = { professor: "", location: "", start: "08:00", end: "09:30" };

  it("follows the start along the usual blocks", () => {
    expect(withStart(slot, "09:45", usual, false)).toMatchObject({ start: "09:45", end: "11:15" });
    expect(withStart(slot, "10:00", usual, false).end).toBe("09:30");
  });

  it("stays once it was typed", () => {
    expect(hasOwnEnd(slot, usual)).toBe(false);
    expect(hasOwnEnd({ ...slot, end: "" }, usual)).toBe(false);
    expect(hasOwnEnd({ ...slot, end: "10:00" }, usual)).toBe(true);
    expect(withStart({ ...slot, end: "10:00" }, "09:45", usual, true).end).toBe("10:00");
  });
});
