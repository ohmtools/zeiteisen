import { sameName } from "@/lib/primitives/name";
import type { OwnDegreeFile } from "@/lib/primitives/storage";
import type { DegreeProgram } from "@/lib/primitives/subject";

// Apart from `degrees.ts`: the settings' check stays out of the first load.
export function withOwnDegrees(
  held: readonly OwnDegreeFile[],
  added: readonly OwnDegreeFile[],
): OwnDegreeFile[] {
  return [...held.filter((own) => !added.some((file) => sameName(file.name, own.name))), ...added];
}

export function inCatalogSpelling(
  own: readonly OwnDegreeFile[],
  programs: readonly DegreeProgram[],
): OwnDegreeFile[] {
  const free = programs.filter((program) => !own.some((file) => file.name === program));
  return own.map((file) => {
    if (programs.includes(file.name)) return file;
    const name = free.find((program) => sameName(program, file.name));
    return name === undefined ? file : { ...file, name };
  });
}
