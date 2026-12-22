import { dropCatalogResponses } from "@/lib/catalog";
import { setLeaving } from "@/lib/refresh";
import {
  ACTIVE_KEY,
  CATALOG_KEY,
  CATALOG_MODE_KEY,
  CATALOG_URL_KEY,
  DATES_KEY,
  DEGREES_KEY,
  IOS_HINT_KEY,
  LOCATIONS_KEY,
  NOTES_KEY,
  NOTES_STRIP_KEY,
  PROFILES_KEY,
  SOURCES_KEY,
} from "@/lib/primitives/storage";

export const STORAGE_PARTS = {
  profiles: [PROFILES_KEY, ACTIVE_KEY],
  notes: [NOTES_KEY],
  files: [DATES_KEY, SOURCES_KEY, LOCATIONS_KEY, DEGREES_KEY],
  catalog: [CATALOG_KEY],
  settings: [CATALOG_MODE_KEY, CATALOG_URL_KEY, IOS_HINT_KEY, NOTES_STRIP_KEY, CATALOG_KEY],
} as const;

type StoragePart = keyof typeof STORAGE_PARTS;

export type DataPart = StoragePart | "app";

const storageParts = Object.keys(STORAGE_PARTS) as StoragePart[];

export const dataParts: readonly DataPart[] = [...storageParts, "app"];

type RemovableStore = Pick<Storage, "removeItem" | "clear">;

export function deleteData(parts: readonly DataPart[], store?: RemovableStore): boolean {
  try {
    const target = store ?? globalThis.localStorage;
    if (storageParts.every((part) => parts.includes(part))) {
      target.clear();
      return true;
    }
    for (const part of storageParts) {
      if (parts.includes(part)) for (const key of STORAGE_PARTS[part]) target.removeItem(key);
    }
    return true;
  } catch {
    return false;
  }
}

export async function deleteAppFiles(): Promise<void> {
  try {
    const registrations = (await globalThis.navigator?.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(registrations.map((registration) => registration.unregister()));
  } catch {}
  try {
    if (!globalThis.caches) return;
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  } catch {}
}

export async function resetAndReload(parts: readonly DataPart[]): Promise<boolean> {
  setLeaving(true);
  if (!deleteData(parts)) {
    setLeaving(false);
    return false;
  }
  if (parts.includes("catalog") || parts.includes("settings")) await dropCatalogResponses();
  if (parts.includes("app")) await deleteAppFiles();
  location.reload();
  return true;
}
