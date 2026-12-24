import { getLocale, m } from "@/i18n";
import { timetableNameOf, type Catalog, type CatalogEntry } from "@/lib/primitives/catalog";
import { cleanTimetableName } from "@/lib/names";
import { compareNames, uniqueNames } from "@/lib/primitives/name";
import type { Profile, ProfileName } from "@/lib/primitives/profile";
import { sourceOf, type SubjectsHash, type SubjectsSource } from "@/lib/primitives/subject";
import { loadSource, type TimetableName, type TimetableSource } from "@/lib/primitives/timetable";

export type RowKind = "catalog" | "profile" | "upload" | "empty";

export type LibraryRow = {
  key: string;
  name: TimetableName;
  hash: SubjectsHash;
  kind: RowKind;
  profileName?: ProfileName;
  // The target's own copy: not listed, it only blocks rows with the same content.
  held: boolean;
  modified?: CatalogEntry["modified"];
  source: SubjectsSource;
  copy?: TimetableSource;
  // Shown, to tell two copies of the same content apart.
  selection?: { enabled: number; total: number };
};

type Input = {
  profiles: readonly Profile[];
  catalog: Catalog;
  uploaded: readonly TimetableSource[];
  empties?: readonly TimetableSource[];
  target?: Profile;
};

export const uploadKey = (index: number) => "u:" + index;
export const emptyKey = (index: number) => "e:" + index;

const KIND_ORDER: Record<RowKind, number> = { empty: 0, catalog: 1, profile: 2, upload: 3 };

// One row per source, never merged (user decision).
export function libraryRows({
  profiles,
  catalog,
  uploaded,
  empties = [],
  target,
}: Input): LibraryRow[] {
  const rows: LibraryRow[] = [];

  for (const entry of catalog.timetables) {
    const source = catalog.sources(entry.hash).find((one) => catalog.entryOf(one.origin) === entry);
    if (!source) continue;
    rows.push({
      key: "c:" + entry.path,
      name: timetableNameOf(entry),
      hash: entry.hash,
      kind: "catalog",
      held: false,
      modified: entry.modified,
      source,
    });
  }

  for (const profile of profiles) {
    for (const timetable of profile.timetables) {
      rows.push({
        key: "p:" + JSON.stringify([profile.name, timetable.name]),
        name: timetable.name,
        hash: timetable.subjects.hash(),
        kind: "profile",
        profileName: profile.name,
        held: profile.name === target?.name,
        source: sourceOf(timetable),
        copy: { name: timetable.name, origin: timetable.origin, subjects: timetable.subjects },
        selection: {
          enabled: timetable.subjects.toExtra().filter((extra) => extra.enabled).length,
          total: timetable.subjects.length,
        },
      });
    }
  }

  uploaded.forEach((timetable, i) => {
    rows.push({
      key: uploadKey(i),
      name: timetable.name,
      hash: timetable.subjects.hash(),
      kind: "upload",
      held: false,
      source: sourceOf(timetable),
    });
  });

  const fresh = empties.map((timetable, i): LibraryRow => ({
    key: emptyKey(i),
    name: timetable.name,
    hash: "e:" + i,
    kind: "empty",
    held: false,
    source: sourceOf(timetable),
  }));

  const sorted = rows.sort(
    (a, b) =>
      compareNames(a.name, b.name) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      compareNames(a.profileName ?? "", b.profileName ?? ""),
  );
  return [...fresh, ...sorted];
}

// What was added in the dialog itself stays in sight, whatever is searched.
function matchesSearch(row: LibraryRow, query: string): boolean {
  if (row.kind === "empty" || row.kind === "upload") return true;
  const lower = (text: string) => text.toLocaleLowerCase(getLocale());
  return lower(row.name).includes(lower(query.trim()));
}

function folderOf(row: LibraryRow): string {
  const { origin } = row.source;
  if (row.kind !== "catalog" || origin.kind !== "catalog") return "";
  return origin.path.split("/").slice(0, -1).join("/");
}

export type Section = { key: string; title: string | null; rows: LibraryRow[] };

function sectionOf(row: LibraryRow): Omit<Section, "rows"> & { place: number } {
  if (row.kind === "profile") return { key: "p", title: m.picker_other_profiles(), place: 2 };
  if (row.kind !== "catalog") return { key: "new", title: null, place: 0 };
  const folder = folderOf(row);
  return {
    key: `c:${folder}`,
    title: folder ? m.picker_catalog_folder({ folder }) : m.picker_source_catalog(),
    place: 1,
  };
}

// What was added in the dialog, the catalog folder by folder, the other profiles.
export function sectionsOf(rows: readonly LibraryRow[], query: string): Section[] {
  const sections = new Map<string, Section & { place: number }>();
  for (const row of rows) {
    if (row.held || !matchesSearch(row, query)) continue;
    const own = sectionOf(row);
    const section = sections.get(own.key) ?? { ...own, rows: [] };
    section.rows.push(row);
    sections.set(own.key, section);
  }
  return [...sections.values()].sort((a, b) => a.place - b.place || compareNames(a.key, b.key));
}

function sourceLabel(row: LibraryRow): string {
  if (row.kind === "catalog") return m.picker_source_catalog();
  if (row.kind === "upload") return m.picker_source_upload();
  if (row.kind === "empty") return m.picker_source_empty();
  return m.picker_source_profile({ name: row.profileName ?? "" });
}

export function statusOf(row: LibraryRow, addedAs: string | undefined): string {
  const date = new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium" });
  return [
    sourceLabel(row),
    row.selection ? m.picker_selection(row.selection) : null,
    row.modified ? m.picker_modified({ date: date.format(new Date(row.modified)) }) : null,
    addedAs !== undefined && addedAs !== row.name ? m.picker_added_as({ name: addedAs }) : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

// Named in the error when it cannot be downloaded.
export function fileOf({ source, name }: LibraryRow): string {
  return source.origin.kind === "catalog" ? source.origin.path : name;
}

// Fresh uploads are ticked, except one whose content is picked already.
export function withPicked(
  rows: LibraryRow[],
  picked: ReadonlySet<string>,
  keys: readonly string[],
): Set<string> {
  const next = new Set(picked);
  for (const key of keys) if (!blockedRows(rows, next).has(key)) next.add(key);
  return next;
}

// A profile never gets the same content twice (user decision).
export function blockedRows(rows: LibraryRow[], picked: ReadonlySet<string>): Set<string> {
  const blocked = new Set<string>();
  const claimed = new Set<SubjectsHash>();
  const anchors = [
    ...rows.filter((row) => row.held),
    ...rows.filter((row) => !row.held && picked.has(row.key)),
  ];
  for (const row of anchors) {
    if (claimed.has(row.hash)) {
      if (!row.held) blocked.add(row.key);
    } else claimed.add(row.hash);
  }
  for (const row of rows) {
    if (row.held || picked.has(row.key)) continue;
    if (claimed.has(row.hash)) blocked.add(row.key);
  }
  return blocked;
}

export function finalNames(
  rows: LibraryRow[],
  picked: ReadonlySet<string>,
  held: Iterable<TimetableName>,
): Map<string, TimetableName> {
  const landing = rows.filter((row) => !row.held && picked.has(row.key));
  const names = uniqueNames(
    held,
    landing.map((row) => cleanTimetableName(row.name)),
  );
  return new Map(landing.map((row, i) => [row.key, names[i]]));
}

export async function loadRow(row: LibraryRow): Promise<TimetableSource | null> {
  return row.copy ?? loadSource(row.source);
}
