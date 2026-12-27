import { afterEach, describe, expect, it, vi } from "vitest";

import { reference } from "../../../test/reference";
import {
  eachTextOnce,
  type NameProblem,
  sameName,
  typedName,
  wrongWith,
} from "./names";
import { allNumbered, byName, messageOf, nameInFile, repaired } from "./naming";
import { sayModel } from "~/lib/testing";

const PROBLEMS: Record<string, NameProblem> = {
  empty: "empty",
  chars: "nameHasForbiddenCharacters",
  end: "nameEndsWithDot",
  reserved: "nameReservedOnWindows",
  long: "nameTooLong",
};

const names = reference<
  string,
  {
    problem: string | null;
    message?: { de: string; en: string };
    timetable: { de: string; en: string };
    download: string;
  }
>("model-names").cases;

afterEach(() => vi.unstubAllGlobals());

describe("a name", () => {
  it.each(names)("$name", ({ given, expected }) => {
    const { problem, message, timetable, download } = expected;
    expect(wrongWith(given)).toBe(
      problem === null ? undefined : PROBLEMS[problem],
    );
    expect(messageOf(given, sayModel.de)).toBe(message?.de);
    expect(messageOf(given, sayModel.en)).toBe(message?.en);
    expect(repaired(given) || "Neuer Stundenplan").toBe(timetable.de);
    expect(repaired(given) || "New timetable").toBe(timetable.en);
    expect(repaired(given) || "profile").toBe(download);
  });

  it("is judged as it is typed, but for the spaces around it and its Unicode form", () => {
    expect(typedName("  Größe ".normalize("NFD"))).toBe("Größe");
  });

  it.each([
    "con" + " ".repeat(300) + "x",
    "con." + "x".repeat(300),
    "con " + ".".repeat(300) + "x",
    "a".repeat(244) + "ü.",
    "a".repeat(244) + " .b",
    "x\u00a0.",
    ". <",
    "\ud83d",
  ])("%j is a name once it is repaired, and stays so", (name) => {
    const once = repaired(name);
    expect(wrongWith(once)).toBeUndefined();
    expect(repaired(once)).toBe(once);
  });

  it("of any length does not stop the app", () => {
    expect(repaired("a" + ".".repeat(200_000) + "a")).toBe("a");
    expect(repaired("a" + ". ".repeat(200_000))).toBe("a");
  });

  it("is empty where its first character alone is too long", () =>
    expect(repaired("a" + "\u0308".repeat(200))).toBe(""));

  it("is cut between code points where the browser knows no others", () => {
    vi.stubGlobal("Intl", {});
    expect(repaired("x".repeat(242) + "😀")).toBe("x".repeat(242));
  });
});

describe("names made different", () => {
  it.each(
    reference<{ taken: string[]; wanted: string[] }, string[]>(
      "model-names-unique",
    ).cases,
  )("$name", ({ given: { taken, wanted }, expected }) => {
    const found = allNumbered(wanted, taken);
    expect(found).toEqual(expected);
    expect(found.map(wrongWith).filter(Boolean)).toEqual([]);
  });
});

it("many of one name do not stop the app", () => {
  const all = allNumbered(Array<string>(2000).fill("a"));
  expect(all.slice(0, 2)).toEqual(["a", "a 2"]);
  expect(all.at(-1)).toBe("a 2000");
});

describe("the order of names", () => {
  it.each(reference<string[], string[]>("model-names-order").cases)(
    "$name",
    ({ given, expected }) => expect(given.toSorted(byName)).toEqual(expected),
  );
});

it("names are the same whatever the case and the Unicode form", () => {
  expect(sameName("ÜBUNG", "übung".normalize("NFD"))).toBe(true);
  expect(sameName("ß", "SS")).toBe(false);
});

it("texts are the same whatever the Unicode form, but not the case; the first spelling stays", () => {
  const inTwo = "Übung".normalize("NFD");
  expect(eachTextOnce([inTwo, "A", "Übung", "übung", "A"])).toEqual([
    inTwo,
    "A",
    "übung",
  ]);
});

it("a file's name is what follows its folders, without one ending", () => {
  expect(nameInFile("a/b/BEI 3.timetable.json")).toBe("BEI 3.timetable");
  expect(nameInFile("a.timetable/BEI3")).toBe("BEI3");
});
