import * as z from "zod/mini";
import {
  degreeSchema,
  locationsSchema,
  semesterDatesSchema,
  type CatalogLocation,
  type SubjectInformation,
  type SemesterDates,
} from "./meta";
import {
  shortHash,
  subjectsFileSchema,
  subjectsHash,
  type DegreeProgram,
  type Subject,
  type SubjectsHash,
  type SubjectsOrigin,
  type SubjectsSource,
} from "./subject";
import { nameFromFile } from "./name";
import type { TimetableName } from "./timetable";

export const CatalogKind = {
  Locations: "locations",
  Degrees: "degrees",
  Dates: "dates",
  Timetables: "timetables",
} as const;

export type CatalogKind = (typeof CatalogKind)[keyof typeof CatalogKind];

export const TIMETABLES_DIR = "timetables/";

export const DEGREES_DIR = "degrees/";
export const DEGREE_EXTENSION = ".degree";

export type CatalogEntry = {
  path: string;
  kind: CatalogKind;
  hash: string;
  modified?: string;
};

export type CatalogIndex = {
  // Installed clients take any other version for a missing catalog: raising it is a breaking
  // change.
  version: 1;
  generated?: string;
  files: CatalogEntry[];
};

const entrySchema = z.object({
  path: z.string().check(z.minLength(1)),
  kind: z.enum(Object.values(CatalogKind) as [CatalogKind, ...CatalogKind[]]),
  hash: z.string().check(z.minLength(1)),
  modified: z.optional(z.iso.datetime()),
});

export const catalogIndexSchema: z.ZodMiniType<CatalogIndex> = z.object({
  version: z.literal(1),
  generated: z.optional(z.string()),
  files: z._default(z.array(entrySchema), []),
});

const indexHeadSchema = z.object({
  version: z.literal(1),
  generated: z.optional(z.string()),
  files: z._default(z.array(z.unknown()), []),
});

export function parseCatalogIndex(data: unknown): CatalogIndex | null {
  const head = indexHeadSchema.safeParse(data);
  if (!head.success) return null;
  const files = head.data.files.flatMap((one) => {
    const entry = entrySchema.safeParse(one);
    return entry.success ? [entry.data] : [];
  });
  return { ...head.data, files };
}

export function isEntryContent(entry: CatalogEntry, data: unknown): boolean {
  return shortHash(data) === entry.hash;
}

export type FetchJson = (path: string) => Promise<unknown>;

// A stalled connection must not hold up the one running refresh or a dialog's download.
export const FETCH_TIMEOUT_MS = 15_000;

export function httpFetcher(baseUrl = "catalog/", timeoutMs = FETCH_TIMEOUT_MS): FetchJson {
  const base = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
  return async (path) => {
    try {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
      const url = new URL(encoded, new URL(base, globalThis.location?.href));
      const response = await fetch(url, {
        cache: "no-cache",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) return undefined;
      return (await response.json()) as unknown;
    } catch {
      return undefined;
    }
  };
}

const noFetch: FetchJson = async () => undefined;

export function timetableNameOf(entry: CatalogEntry): TimetableName {
  return nameFromFile(entry.path);
}

export function originOf(entry: CatalogEntry): SubjectsOrigin {
  return { kind: "catalog", path: entry.path.slice(TIMETABLES_DIR.length) };
}

// degrees/ is flat (user decision): a subject names its file by the bare name.
export function degreeProgramOf(entry: CatalogEntry): DegreeProgram | null {
  const { path } = entry;
  if (!path.startsWith(DEGREES_DIR) || !path.endsWith(DEGREE_EXTENSION)) return null;
  const name = path.slice(DEGREES_DIR.length, -DEGREE_EXTENSION.length);
  return name && !name.includes("/") ? name : null;
}

export class Catalog {
  readonly index: CatalogIndex | null;
  readonly #fetchJson: FetchJson;

  constructor(index: CatalogIndex | null, fetchJson: FetchJson = noFetch) {
    this.index = index;
    this.#fetchJson = fetchJson;
  }

  static readonly empty = new Catalog(null);

  static async load(fetchJson: FetchJson): Promise<Catalog> {
    return new Catalog(parseCatalogIndex(await fetchJson("index.json")), fetchJson);
  }

  entries(kind: CatalogKind): CatalogEntry[] {
    return (this.index?.files ?? []).filter((entry) => entry.kind === kind);
  }

  get timetables(): CatalogEntry[] {
    return this.entries(CatalogKind.Timetables).filter(
      (entry) => entry.path.startsWith(TIMETABLES_DIR) && entry.path.length > TIMETABLES_DIR.length,
    );
  }

  get dates(): CatalogEntry | null {
    return this.entries(CatalogKind.Dates)[0] ?? null;
  }

  entryOf(origin: SubjectsOrigin): CatalogEntry | null {
    if (origin.kind !== "catalog") return null;
    const path = TIMETABLES_DIR + origin.path;
    return this.timetables.find((entry) => entry.path === path) ?? null;
  }

  json(path: string): Promise<unknown> {
    return this.#fetchJson(path);
  }

  async subjects(entry: CatalogEntry): Promise<Subject[] | null> {
    const parsed = subjectsFileSchema.safeParse(await this.json(entry.path));
    return parsed.success && subjectsHash(parsed.data) === entry.hash ? parsed.data : null;
  }

  sources(hash: SubjectsHash): SubjectsSource[] {
    return this.timetables
      .filter((entry) => entry.hash === hash)
      .map((entry) => ({
        name: timetableNameOf(entry),
        origin: originOf(entry),
        load: () => this.subjects(entry),
      }));
  }
}

export type CatalogCache = {
  index: CatalogIndex | null;
  files: Record<string, { hash: string; data: unknown }>;
};

export const catalogCacheSchema: z.ZodMiniType<CatalogCache> = z.object({
  index: z._default(z.nullable(catalogIndexSchema), null),
  files: z._default(z.record(z.string(), z.object({ hash: z.string(), data: z.unknown() })), {}),
});

export const emptyCatalogCache: CatalogCache = { index: null, files: {} };

export function cached(cache: CatalogCache, entry: CatalogEntry, allowStale = false): unknown {
  const hit = cache.files[entry.path];
  if (!hit) return undefined;
  return allowStale || hit.hash === entry.hash ? hit.data : undefined;
}

export async function refreshCache(
  cache: CatalogCache,
  catalog: Catalog,
  refresh = true,
): Promise<{ cache: CatalogCache; updated: Set<CatalogKind> }> {
  const updated = new Set<CatalogKind>();
  if (!catalog.index) return { cache, updated };

  const small = catalog.index.files.filter((entry) => entry.kind !== CatalogKind.Timetables);
  const current = small.map((entry) => cached(cache, entry, !refresh) !== undefined);
  // At once, so a stall costs one timeout, not one per file.
  const downloads = await Promise.all(
    small.map((entry, i) => (current[i] ? Promise.resolve(undefined) : catalog.json(entry.path))),
  );
  const files: CatalogCache["files"] = {};
  small.forEach((entry, i) => {
    const before = cache.files[entry.path];
    const data = downloads[i];
    if (current[i] || data === undefined) {
      if (before) files[entry.path] = before;
      return;
    }
    const hash = shortHash(data);
    files[entry.path] = { hash, data };
    if (before && before.hash !== hash) updated.add(entry.kind);
  });

  return { cache: { index: catalog.index, files }, updated };
}

export function parseLocations(payload: unknown): Record<string, CatalogLocation> {
  const parsed = locationsSchema.safeParse(payload);
  if (!parsed.success) return {};
  return Object.fromEntries(
    parsed.data.locations.map((location) => [location.code.toUpperCase(), location]),
  );
}

export function parseDegree(payload: unknown): Record<string, SubjectInformation> | null {
  const parsed = degreeSchema.safeParse(payload);
  if (!parsed.success) return null;
  return Object.fromEntries(parsed.data.subjects.map((info) => [info.code.toUpperCase(), info]));
}

export function parseDates(payload: unknown): SemesterDates | null {
  const parsed = semesterDatesSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

// ignore: nothing is read and nothing of the catalog used. freeze: the index is read, the files
// stay.
export type CatalogMode = "ignore" | "auto" | "freeze";

export const catalogModeSchema: z.ZodMiniType<CatalogMode> = z.enum(["ignore", "auto", "freeze"]);

export type DatesSource = { path: string; hash: string };

export type CatalogSources = {
  dates: DatesSource | null;
  datesManual: boolean;
};

export const catalogSourcesSchema: z.ZodMiniType<CatalogSources> = z.object({
  dates: z._default(
    z.nullable(
      z.object({ path: z.string().check(z.minLength(1)), hash: z.string().check(z.minLength(1)) }),
    ),
    null,
  ),
  datesManual: z._default(z.boolean(), false),
});

export const emptySources: CatalogSources = { dates: null, datesManual: false };

export function datesToInstall(
  sources: CatalogSources,
  catalog: Catalog,
  autoUpdate = true,
): CatalogEntry | null {
  const entry = catalog.dates;
  if (!entry || sources.datesManual) return null;
  if (sources.dates && !autoUpdate) return null;
  const current = sources.dates?.path === entry.path && sources.dates.hash === entry.hash;
  return current ? null : entry;
}
