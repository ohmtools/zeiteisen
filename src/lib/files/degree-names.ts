import type { DegreeProgram } from "~/lib/model/degree-programs";
import { sameName, typedName } from "~/lib/model/names";
import { messageOf, type SayModel } from "~/lib/model/naming";
import { spelledAsIn } from "~/lib/modules";

/** The name proposed for a degree program's file. `""`: the user has to type one. */
export const degreeProgramNameIn = (file: string) =>
  file.replace(/\.degree$/, "");

export interface DegreeProgramName {
  /** As it will be stored */
  name: string;
  /** Said below the field; nothing for an empty name, which does not do either */
  problem?: string;
  replaces?: "own" | "catalog";
}

/** What becomes of the names typed for files that are loaded together */
export function degreeProgramNames(
  typed: string[],
  { own, catalog }: { own: string[]; catalog: string[] },
  say: SayModel,
): DegreeProgramName[] {
  const names = typed.map((text) => {
    const [name] = spelledAsIn(catalog, [typedName(text)]);
    return name;
  });
  return names.map((name, i) => {
    const has = (others: string[]) =>
      others.some((other) => sameName(other, name));
    const problem =
      messageOf(name, say) ??
      (name && has(names.slice(0, i))
        ? say("degreeProgramNameTwice")
        : undefined);
    const replaces = has(own) ? "own" : has(catalog) ? "catalog" : undefined;
    return { name, ...(problem && { problem }), ...(replaces && { replaces }) };
  });
}

/** The user's own with the loaded ones, which replace those of their name */
export const withLoaded = (own: DegreeProgram[], loaded: DegreeProgram[]) => [
  ...own.filter(({ name }) =>
    loaded.every((program) => !sameName(program.name, name)),
  ),
  ...loaded,
];
