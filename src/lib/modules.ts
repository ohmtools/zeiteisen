import { degreeProgramsIn } from "./catalog/entries";
import type { Catalog } from "./model/catalog";
import { read } from "./model/checks";
import {
  type DegreeProgram,
  type Module,
  ModulesSchema,
} from "./model/degree-programs";
import type { Lesson } from "./model/lesson";
import { composed, sameName, spelled } from "./model/names";

/** Lessons use the catalog's spelling: under it the user's own are found, too, unless they have both. */
export const spelledAsIn = (catalog: string[], own: string[]): string[] =>
  own.map((name) => {
    if (catalog.includes(name)) return name;
    const other = catalog.find((other) => sameName(other, name));
    return other === undefined || own.includes(other) ? name : other;
  });

/** Those in use, by the names that lessons call them. The user's own replace the catalog's. */
export function degreePrograms(
  { index, files }: Catalog,
  own: DegreeProgram[],
): DegreeProgram[] {
  const listed = degreeProgramsIn(index);
  const names = spelledAsIn(
    listed.map(({ name }) => name),
    own.map(({ name }) => name),
  );
  const ofCatalog = listed.flatMap(({ name, file }) => {
    if (names.includes(name)) return [];
    const modules = read(ModulesSchema, files[file.path]?.data);
    return modules ? [{ name, modules }] : [];
  });
  return [
    ...ofCatalog,
    ...own.map(({ modules }, i) => ({ name: names[i], modules })),
  ];
}

/** The one that a lesson calls by this name */
export const programOf = (name: string, programs: DegreeProgram[]) =>
  programs.find((one) => composed(one.name) === composed(name));

/** Without an entry of its own `TEG/B` belongs to `TEG`. */
export function moduleOf(
  { name, degreeProgram }: Pick<Lesson, "name" | "degreeProgram">,
  programs: DegreeProgram[],
): Module | undefined {
  const modules = programOf(degreeProgram ?? "", programs)?.modules ?? [];
  for (
    let code: string | undefined = spelled(name);
    code !== undefined;
    code = /^(.+)\/[^/]+$/s.exec(code)?.[1]
  ) {
    const module = modules.findLast((one) => spelled(one.code) === code);
    if (module) return module;
  }
}
