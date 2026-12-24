import { m } from "@/i18n";
import type { CatalogMode } from "@/lib/primitives/catalog";

export const CATALOG_MODES: readonly CatalogMode[] = ["ignore", "auto", "freeze"];

export function isCatalogMode(value: unknown): value is CatalogMode {
  return CATALOG_MODES.some((mode) => mode === value);
}

export function ownFilesText(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? m.data_own_file() : m.data_own_files({ count });
}

// The row of dates or locations: it loads an own file, or goes back to the catalog's,
// which an ignored catalog does not have.
export function ownFileRow(
  own: boolean,
  catalogIgnored: boolean,
  labels: { load: string; back: string },
): { label: string; note?: string; disabled: boolean } {
  if (!own) return { label: labels.load, disabled: false };
  return { label: labels.back, note: m.data_own_file(), disabled: catalogIgnored };
}
