import { expect, test } from "vitest";
import * as z from "zod/mini";
import { dated, subject } from "./fixtures.test-util";
import {
  breaksHash,
  formatTime,
  HASH_LENGTH,
  isDuplicate,
  isIsoDate,
  parseTime,
  sameSubject,
  subjectSchema,
  Subjects,
  subjectsHash,
} from "./subject";

test("subjectsHash is order-independent and stable: links, refusals and catalogs hold it", () => {
  const a = subject("A");
  const b = subject("B", { group: { category: 2, index: 1 } });
  expect(subjectsHash([a, b])).toHaveLength(HASH_LENGTH);
  expect(subjectsHash([a, b])).toBe(subjectsHash([b, a]));
  expect(subjectsHash([a, b])).toMatchInlineSnapshot(`"mzxJ4p-m"`);
});

test("subjectSchema stores listed dates in one order: the hash would tell orders apart", () => {
  const parse = (...dates: string[]) =>
    subjectSchema.parse(subject("D", { repeat: dated(...dates) }));
  const sorted = parse("2026-10-05", "2026-10-12");
  expect(sorted.repeat).toEqual(dated("2026-10-05", "2026-10-12"));
  expect(parse("2026-10-12", "2026-10-05", "2026-10-12")).toEqual(sorted);
  expect(subjectsHash([parse("2026-10-12", "2026-10-05")])).toBe(subjectsHash([sorted]));
  expect(subjectSchema.safeParse(subject("D", { repeat: dated("2026-13-01") })).success).toBe(
    false,
  );
  expect(subjectSchema.safeParse(subject("D", { repeat: dated() })).success).toBe(false);
});

test("an optional key set to undefined makes another subject: it has to be left out", () => {
  const without = subject("A");
  expect(sameSubject(without, { ...without, note: undefined })).toBe(false);
  expect(subjectsHash([without])).not.toBe(subjectsHash([{ ...without, note: undefined }]));
  expect(Object.keys(subjectSchema.parse(without)).sort()).toEqual(Object.keys(without).sort());
});

test("Subjects shares no list with the outside", () => {
  const given = [subject("A")];
  const subjects = Subjects.fromSubjects(given, () => ({}));
  given.push(subject("B"));
  subjects.toSubjects().push(subject("C"));
  subjects.toExtra().push({});
  expect(subjects.toJSON()).toEqual({ subjects: [subject("A")], extra: [{}] });
});

test("isDuplicate finds the same subject elsewhere, never the one being edited", () => {
  const subjects = Subjects.fromSubjects([subject("M1"), subject("PH")], () => ({}));
  expect(isDuplicate(subjects, subject("M1"))).toBe(true);
  expect(isDuplicate(subjects, subject("M1"), 0)).toBe(false);
  expect(isDuplicate(subjects, subject("M1"), 1)).toBe(true);
  expect(isDuplicate(subjects, subject("M2"))).toBe(false);
  expect(sameSubject(subject("M1"), subject("M1", { note: "x" }))).toBe(false);
});

test("a slot must end after it starts, weekly and dated alike", () => {
  const weekly = subject("A");
  const backwards = { ...weekly.repeat, endTime: { hour: 8, minute: 0 } };
  expect(subjectSchema.safeParse(weekly).success).toBe(true);
  const refused = subjectSchema.safeParse({ ...weekly, repeat: backwards });
  expect(refused.success).toBe(false);
  expect(refused.error?.issues[0].path).toEqual(["repeat", "endTime"]);

  const once = dated("2026-10-05");
  if (once.type !== "I") throw new Error("dated fixture");
  const [slot] = once.dates;
  const late = { ...once, dates: [{ ...slot, startTime: { hour: 10, minute: 0 } }] };
  expect(subjectSchema.safeParse({ ...weekly, repeat: late }).success).toBe(false);
});

test("an apostrophe right before , ] or } is refused: the hash could not tell it apart", () => {
  const forged = subject("X',note:'n");
  const real = subject("X", { note: "n" });
  expect(subjectsHash([forged])).toBe(subjectsHash([real]));
  expect(subjectSchema.safeParse(forged).success).toBe(false);
  expect(subjectSchema.safeParse(real).success).toBe(true);
  for (const text of ["a',b", "a']", "a'}", "'}"]) expect(breaksHash(text)).toBe(true);
  for (const text of ["O'Neill", "don't", "it's'", "'", "Raum 'A'", "a\n'b", ""]) {
    expect(breaksHash(text)).toBe(false);
  }
  const base = subject("M1");
  const weeklyRepeat = base.repeat as Extract<typeof base.repeat, { day: unknown }>;
  const badInEachFreeText = [
    { ...base, note: "a',b" },
    { ...base, degreeProgram: "B-EI',x" },
    { ...base, repeat: { ...weeklyRepeat, location: "WE']" } },
    { ...base, repeat: { ...weeklyRepeat, professor: "O'}" } },
    {
      ...base,
      repeat: {
        type: "I",
        dates: [
          {
            date: "2026-10-05",
            professor: "x',y",
            location: "",
            startTime: { hour: 8, minute: 0 },
            endTime: { hour: 9, minute: 30 },
          },
        ],
      },
    },
  ];
  for (const bad of badInEachFreeText) expect(subjectSchema.safeParse(bad).success).toBe(false);
  expect(subjectSchema.safeParse({ ...base, note: "Prof. O'Neill, don't forget" }).success).toBe(
    true,
  );
});

test("the JSON schema carries the apostrophe rule: the AI skill checks files with it", () => {
  const schema = z.toJSONSchema(subjectSchema, { io: "input" });
  const pattern = new RegExp((schema.properties!.name as { pattern: string }).pattern);
  expect(pattern.test("O'Neill")).toBe(true);
  expect(pattern.test("X',note:'n")).toBe(false);
});

test("times read and write as HH:MM", () => {
  expect(parseTime("08:15")).toEqual({ hour: 8, minute: 15 });
  expect(parseTime(" 8:15 ")).toEqual({ hour: 8, minute: 15 });
  expect(parseTime("24:00")).toBeNull();
  expect(parseTime("")).toBeNull();
  expect(formatTime({ hour: 8, minute: 5 })).toBe("08:05");
});

test("isIsoDate takes real calendar dates only", () => {
  expect(isIsoDate("2026-10-05")).toBe(true);
  expect(isIsoDate("2026-02-30")).toBe(false);
  expect(isIsoDate("5.10.2026")).toBe(false);
  expect(isIsoDate("")).toBe(false);
});
