import { m } from "@/i18n";
import { nameProblemText } from "@/lib/names";
import { normalizeName, sameName } from "@/lib/primitives/name";
import type { OwnDegreeFile } from "@/lib/primitives/storage";

export type DegreeName = {
  name: string;
  problem: string | null;
  replaces: "own" | "catalog" | null;
};

export function degreeNames(
  typed: readonly string[],
  held: readonly OwnDegreeFile[],
  catalog: readonly string[],
): DegreeName[] {
  const normalized = typed.map(normalizeName);
  return normalized.map((name, i) => {
    const repeated = normalized.findIndex((other) => sameName(other, name)) !== i;
    const catalogName = catalog.includes(name)
      ? name
      : catalog.find((program) => sameName(program, name));
    return {
      name: catalogName ?? name,
      problem: nameProblemText(name) ?? (repeated ? m.degree_name_duplicate() : null),
      replaces: held.some((own) => sameName(own.name, name))
        ? "own"
        : catalogName !== undefined
          ? "catalog"
          : null,
    };
  });
}
