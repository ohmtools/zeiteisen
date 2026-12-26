import {
  ACTIVE,
  CATALOG,
  CATALOG_MODE,
  CATALOG_URL,
  DATES,
  DEGREES,
  IOS_HINT,
  LOCATIONS,
  NOTES,
  PROFILES,
  RETIRED_KEY,
  SOURCES,
} from "~/lib/storage";

/** What can be deleted, in the order of the list */
export const PARTS = [
  "profiles",
  "notes",
  "files",
  "catalogCopies",
  "settings",
  "appFiles",
] as const;
export type Part = (typeof PARTS)[number];

const KEYS: Record<Part, string[]> = {
  profiles: [PROFILES.key, ACTIVE.key],
  notes: [NOTES.key],
  files: [DATES.key, SOURCES.key, LOCATIONS.key, DEGREES.key],
  catalogCopies: [CATALOG.key],
  // The copies may be those of another address than the next one.
  settings: [
    CATALOG_MODE.key,
    CATALOG_URL.key,
    IOS_HINT.key,
    RETIRED_KEY,
    CATALOG.key,
  ],
  appFiles: [],
};

/**
 * The keys that go with these parts. With every part of the storage they are also all others of those
 * `stored`: the way out of a broken storage.
 */
export function keysOf(parts: ReadonlySet<Part>, stored: string[]): string[] {
  const keys = [...parts].flatMap((part) => KEYS[part]);
  const isEverything = PARTS.every(
    (part) => parts.has(part) || part === "appFiles",
  );
  return [...new Set(isEverything ? [...keys, ...stored] : keys)];
}

/** Whether the copies of the service worker go, too */
export const hasCopies = (parts: ReadonlySet<Part>) =>
  parts.has("catalogCopies") || parts.has("settings");
