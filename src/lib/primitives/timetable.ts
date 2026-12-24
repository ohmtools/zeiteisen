import * as z from "zod/mini";
import { nameFromFile } from "./name";
import {
  findSubjects,
  originSchema,
  subjectSchema,
  subjectsFileSchema,
  Subjects,
  type Subject,
  type SubjectsHash,
  type SubjectsOrigin,
  type SubjectsSource,
} from "./subject";
import { base64UrlToBoolArray, boolArrayToBase64Url } from "./bitCodec";
import type { Catalog, CatalogEntry } from "./catalog";
import type { Profile } from "./profile";

export type TimetableName = string;

export type TimetableSubjectExtra = {
  enabled: boolean;
};

export type Timetable = {
  name: TimetableName;
  subjects: Subjects<TimetableSubjectExtra>;
  origin: SubjectsOrigin;
  rejected: string[];
};

export type TimetableSource = Pick<Timetable, "name" | "origin" | "subjects">;

export function setSubjectsEnabled(
  timetable: Timetable,
  indexes: readonly number[],
  enabled: boolean,
): Timetable {
  if (indexes.length === 0) return timetable;
  const wanted = new Set(indexes);
  const subjects = timetable.subjects.withMappedExtra((extra, i) =>
    wanted.has(i) ? { ...extra, enabled } : extra,
  );
  return { ...timetable, subjects };
}

// Edited content is the user's own: the catalog has no more updates for it.
export function withEditedSubjects(
  timetable: Timetable,
  subjects: Subjects<TimetableSubjectExtra>,
): Timetable {
  return { ...timetable, subjects, origin: { kind: "local" }, rejected: [] };
}

export function enabledSubjects(timetable: Timetable): { index: number; subject: Subject }[] {
  return timetable.subjects
    .map((subject, extra, index) => ({ subject, extra, index }))
    .filter(({ extra }) => extra.enabled)
    .map(({ subject, index }) => ({ index, subject }));
}

export function getTimetableFile(timetable: Timetable): Subject[] {
  return timetable.subjects.toSubjects();
}

export type TimetableFileResult =
  | { source: TimetableSource }
  | { error: "content"; issues: z.core.$ZodError }
  | { error: "name" };

// local, even when its content is in the catalog, too.
export function parseTimetableFile(json: unknown, fileName: string): TimetableFileResult {
  const parsed = subjectsFileSchema.safeParse(json);
  if (!parsed.success) return { error: "content", issues: parsed.error };
  const name = nameFromFile(fileName);
  if (!name) return { error: "name" };
  return {
    source: {
      name,
      origin: { kind: "local" },
      subjects: Subjects.fromSubjects(parsed.data, () => ({ enabled: true })),
    },
  };
}

export function catalogUpdate(timetable: Timetable, catalog: Catalog): CatalogEntry | null {
  const entry = catalog.entryOf(timetable.origin);
  if (!entry) return null;
  if (entry.hash === timetable.subjects.hash()) return null;
  if (timetable.rejected.includes(entry.hash)) return null;
  return entry;
}

export function timetableHasUpdate(timetable: Timetable, catalog: Catalog): boolean {
  return catalogUpdate(timetable, catalog) !== null;
}

// A class the update changed arrives switched on, also one the user had switched off (user
// decision, 2026-12-21): what changes at the start of a semester has to be seen, it may mean
// changing groups.
export async function update(timetable: Timetable, catalog: Catalog): Promise<Timetable | null> {
  const entry = catalogUpdate(timetable, catalog);
  if (!entry) return null;
  const subjects = await catalog.subjects(entry);
  if (!subjects) return null;
  return {
    ...timetable,
    subjects: timetable.subjects.withNewSubjects(subjects, () => ({ enabled: true })),
  };
}

// For good; a later, different version is offered again.
export function rejectUpdate(timetable: Timetable, catalog: Catalog): Timetable {
  const entry = catalogUpdate(timetable, catalog);
  if (!entry) return timetable;
  return { ...timetable, rejected: [...timetable.rejected, entry.hash] };
}

export async function loadSource(source: SubjectsSource): Promise<TimetableSource | null> {
  const subjects = await source.load();
  if (!subjects) return null;
  return {
    name: source.name,
    origin: source.origin,
    subjects: Subjects.fromSubjects(subjects, () => ({ enabled: true })),
  };
}

export async function findTimetable(
  hash: SubjectsHash,
  profiles: readonly Profile[],
  catalog?: Catalog,
): Promise<TimetableSource | null> {
  for (const source of findSubjects(hash, profiles, catalog)) {
    const loaded = await loadSource(source);
    if (loaded) return loaded;
  }
  return null;
}

export type SharedTimetableSubjects = string;

export function getSharedSubjects<T extends TimetableSubjectExtra>(
  subjects: Subjects<T>,
): SharedTimetableSubjects {
  subjects = subjects.toCanonical();
  const encoded = subjects.map((_, e) => e.enabled);

  return boolArrayToBase64Url(encoded);
}

// No name, no version, no compression: the envelope with v: 1 is the app's (src/lib/share.ts).
export type SharedTimetable = {
  hash: SubjectsHash;
  subjects?: SharedTimetableSubjects;
};

export function getSharedTimetable(t: Timetable): SharedTimetable {
  const hash = t.subjects.hash();
  if (t.subjects.every((_, e) => e.enabled)) return { hash };
  return { hash, subjects: getSharedSubjects(t.subjects) };
}

export function parseSharedTimetable(
  t: SharedTimetable,
  b: Pick<Timetable, "name" | "origin" | "subjects">,
): Timetable {
  const subjects = b.subjects.toCanonical();
  const encoded =
    t.subjects === undefined ? null : base64UrlToBoolArray(t.subjects, subjects.length);

  return {
    name: b.name,
    subjects: subjects.withMappedExtra((_, i) => {
      return { enabled: encoded ? encoded[i] : true };
    }),
    origin: b.origin,
    rejected: [],
  };
}

export const timetableJSONSchema = z.object({
  name: z.string().check(z.minLength(1)),
  origin: originSchema,
  rejected: z._default(z.array(z.string()), []),
  subjects: z
    .object({
      subjects: z.array(subjectSchema),
      extra: z.array(z.object({ enabled: z.boolean() })),
    })
    .check(
      z.refine((s) => s.subjects.length === s.extra.length, {
        message: "one extra per subject",
      }),
    ),
});

export type TimetableJSON = z.infer<typeof timetableJSONSchema>;

export function timetableFromJSON(json: TimetableJSON): Timetable {
  return { ...json, subjects: Subjects.fromJSON(json.subjects) };
}

export const sharedTimetableSchema: z.ZodMiniType<SharedTimetable> = z.object({
  hash: z.string().check(z.minLength(1)),
  subjects: z.optional(z.string()),
});
