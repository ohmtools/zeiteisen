import { expect, it } from "vitest";

import { reference } from "../../test/reference";
import { nameInFull } from "./grid/details";
import type { Catalog } from "./model/catalog";
import { degreePrograms, moduleOf, programOf, spelledAsIn } from "./modules";
import { DEGREES } from "./storage";

const { cases } = reference<Record<string, unknown>, unknown>("model-modules");
const [programs, ...lessons] = cases;
const { held, own } = programs.given as {
  held: Catalog;
  own: { degrees: unknown };
};
const known = degreePrograms(held, DEGREES.read(JSON.stringify(own.degrees)));

it(programs.name, () =>
  expect(known.map(({ name }) => name).sort()).toEqual(programs.expected),
);

it.each(lessons)("$name", ({ given, expected }) => {
  const lesson = {
    name: given.class as string,
    degreeProgram: (given.degreeProgram as string | null) ?? undefined,
  };
  expect(moduleOf(lesson, known)?.name.de ?? null).toBe(expected);
});

it.each(
  reference<{ own: string[]; catalog: string[] }, string[]>(
    "model-degrees-spelling",
  ).cases,
)("the user's own: $name", ({ given: { own, catalog }, expected }) => {
  expect(spelledAsIn(catalog, own)).toEqual(expected);
});

it("a class finds its module, however the umlauts of its short name are stored", () => {
  const known = (code: string) => [
    {
      name: "B-EI",
      modules: [
        {
          name: { de: "Übertragungstechnik", en: "Transmission" },
          code,
          sws: { lecture: 4, exercise: 0, laboratory: 0 },
          description: { de: "Inhalt", en: "Contents" },
          test: { de: "Klausur", en: "Exam" },
        },
      ],
    },
  ];
  const [whole, inTwo] = ["ÜT/B", "ÜT/B".normalize("NFD")];
  const of = (name: string, code: string) =>
    moduleOf({ name, degreeProgram: "B-EI" }, known(code))?.code;
  expect(of(whole, "ÜT")).toBe("ÜT");
  expect(of(inTwo, "ÜT")).toBe("ÜT");
  const [module] = known("ÜT")[0].modules;
  expect(nameInFull({ name: inTwo }, module, "de")).toBe(
    "Übertragungstechnik / B",
  );
});

it("a class finds its degree program, however the umlauts of its name are stored", () => {
  const [name, inTwo] = ["B-ÜT", "B-ÜT".normalize("NFD")];
  const { modules } = known.find(({ modules }) => modules.length > 0)!;
  const [{ code }] = modules;
  expect(programOf(inTwo, [{ name, modules }])).toBeDefined();
  expect(
    moduleOf({ name: code, degreeProgram: inTwo }, [{ name, modules }]),
  ).toBeDefined();
});
