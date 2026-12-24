import {
  cached,
  Catalog,
  CatalogKind,
  degreeProgramOf,
  parseDegree,
  parseLocations,
  type CatalogCache,
} from "./catalog";
import type { CatalogLocation, Locations, SubjectInformation } from "./meta";
import type { OwnDegreeFile } from "./storage";
import type { DegreeProgram } from "./subject";

export type DegreeTable = Record<string, SubjectInformation>;

// Always handed on as an argument, never module state: the React Compiler caches a lookup by its
// arguments, and a table it could not see left old names and links on screen.
export type Overrides = {
  locations: Record<string, CatalogLocation>;
  degrees: Record<DegreeProgram, DegreeTable>;
};

export const noOverrides: Overrides = { locations: {}, degrees: {} };

export function overridesOf(
  catalog: Catalog,
  cache: CatalogCache,
  own: { locations: Locations | null; degrees: readonly OwnDegreeFile[] },
): Overrides {
  const [locationsEntry] = catalog.entries(CatalogKind.Locations);
  // Stale copies included (true): an older one beats no names and no links.
  const locations = own.locations
    ? parseLocations(own.locations)
    : locationsEntry
      ? parseLocations(cached(cache, locationsEntry, true))
      : {};
  const degrees: Overrides["degrees"] = {};
  for (const entry of catalog.entries(CatalogKind.Degrees)) {
    const table = parseDegree(cached(cache, entry, true));
    const program = degreeProgramOf(entry);
    if (table && program) degrees[program] = table;
  }
  for (const file of own.degrees) {
    const table = parseDegree(file.data);
    if (table) degrees[file.name] = table;
  }
  return { locations, degrees };
}

export function degreeTableOf(
  degreeProgram: DegreeProgram | undefined,
  tables: Overrides["degrees"],
): DegreeTable | undefined {
  return degreeProgram ? tables[degreeProgram] : undefined;
}

export function infoEntry(code: string, table: DegreeTable): SubjectInformation | undefined {
  return table[code.toUpperCase()];
}

export function splitVariant(code: string): [head: string, variant: string] | null {
  const cut = code.lastIndexOf("/");
  return cut > 0 && cut < code.length - 1 ? [code.slice(0, cut), code.slice(cut + 1)] : null;
}

export function subjectInfoOf(
  name: string,
  degreeProgram: DegreeProgram | undefined,
  tables: Overrides["degrees"],
): SubjectInformation | undefined {
  const table = degreeTableOf(degreeProgram, tables);
  return table && infoIn(name, table);
}

function infoIn(code: string, table: DegreeTable): SubjectInformation | undefined {
  const entry = infoEntry(code, table);
  if (entry) return entry;
  const split = splitVariant(code);
  return split ? infoIn(split[0], table) : undefined;
}

export type BuildingLinks = {
  name?: string;
  mapsUrl?: string;
  siteUrl?: string;
};

export function buildingLinks(
  location: string,
  locations: Overrides["locations"],
): BuildingLinks | null {
  const match = /^\s*([A-Za-z]{2})\./.exec(location);
  if (!match) return null;
  const entry = locations[match[1].toUpperCase()];
  if (!entry) return null;
  return { name: entry.name, mapsUrl: entry.mapsUrl, siteUrl: entry.siteUrl };
}
