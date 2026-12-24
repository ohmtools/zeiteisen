import {
  CatalogKind,
  type Catalog,
  degreeProgramOf,
  httpFetcher,
  type CatalogCache,
  type CatalogEntry,
  type CatalogIndex,
  type CatalogSources,
  type FetchJson,
} from "@/lib/primitives/catalog";
import { degreeSchema, locationsSchema, type Locations } from "@/lib/primitives/meta";
import { sameName } from "@/lib/primitives/name";
import type { OwnDegreeFile } from "@/lib/primitives/storage";
import type { DegreeProgram } from "@/lib/primitives/subject";

export const DEFAULT_CATALOG_URL =
  (import.meta.env.VITE_CATALOG_URL as string | undefined) ?? "catalog/";

export function defaultCatalogHref(): string {
  return new URL(DEFAULT_CATALOG_URL, appRoot()).href;
}

export function catalogFetcher(url: string | null): FetchJson {
  return httpFetcher(url ?? defaultCatalogHref());
}

export function isOwnCatalog(url: string | null): boolean {
  const folder = (href: string) => href.replace(/\/$/, "");
  return url !== null && folder(url) !== folder(defaultCatalogHref());
}

export function degreePrograms(catalog: Catalog): DegreeProgram[] {
  return catalog
    .entries(CatalogKind.Degrees)
    .map(degreeProgramOf)
    .filter((program) => program !== null);
}

export function readableFiles(index: CatalogIndex, fetchJson: FetchJson): FetchJson {
  const kinds = new Map(index.files.map((entry) => [entry.path, entry.kind]));
  return async (path) => {
    const data = await fetchJson(path);
    return isReadable(kinds.get(path), data) ? data : undefined;
  };
}

function isReadable(kind: CatalogKind | undefined, data: unknown): boolean {
  if (kind === CatalogKind.Locations) return locationsSchema.safeParse(data).success;
  if (kind === CatalogKind.Degrees) return degreeSchema.safeParse(data).success;
  return true;
}

export function catalogNews(
  before: CatalogCache,
  after: CatalogCache,
  own: { locations: Locations | null; degrees: readonly OwnDegreeFile[] },
): { locations: boolean; degrees: boolean } {
  const entries = (kind: CatalogKind) =>
    (after.index?.files ?? []).filter((entry) => entry.kind === kind);
  const changed = (entry: CatalogEntry) => {
    const had = before.files[entry.path];
    const has = after.files[entry.path];
    return had !== undefined && has !== undefined && had.hash !== has.hash;
  };
  const replaced = (program: DegreeProgram) =>
    own.degrees.some((file) => sameName(file.name, program));
  return {
    locations: own.locations === null && entries(CatalogKind.Locations).some(changed),
    degrees: entries(CatalogKind.Degrees).some((entry) => {
      const program = degreeProgramOf(entry);
      return program !== null && !replaced(program) && changed(entry);
    }),
  };
}

export function catalogDatesNews(
  before: CatalogSources,
  after: CatalogSources,
  index: CatalogIndex | null,
): boolean {
  const { dates } = after;
  return (
    before.dates !== null &&
    dates !== null &&
    !before.datesManual &&
    !after.datesManual &&
    before.dates.hash !== dates.hash &&
    (index?.files ?? []).some(
      (entry) => entry.kind === CatalogKind.Dates && entry.hash === dates.hash,
    )
  );
}

export function frozenIndex(cache: CatalogCache, index: CatalogIndex): CatalogIndex {
  const listed = new Set(index.files.map((entry) => entry.path));
  const kept = (cache.index?.files ?? []).filter(
    (entry) =>
      entry.kind !== CatalogKind.Timetables &&
      cache.files[entry.path] !== undefined &&
      !listed.has(entry.path),
  );
  return kept.length === 0 ? index : { ...index, files: [...kept, ...index.files] };
}

// The service worker's own copies (`vite.config.ts`): with them an offline start
// would bring the old index right back.
export async function dropCatalogResponses(): Promise<void> {
  try {
    await globalThis.caches?.delete("catalog");
  } catch {}
}

// What the app fetches resolves against this, not against the page: a share link
// opens on `/s/`.
export function appRoot(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href;
}
