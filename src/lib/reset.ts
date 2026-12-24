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
  // The retired key, too: a tab of an older version may have written it again.
  settings: [CATALOG_MODE_KEY, CATALOG_URL_KEY, IOS_HINT_KEY, NOTES_STRIP_KEY, CATALOG_KEY],
} as const;

type StoragePart = keyof typeof STORAGE_PARTS;

export type DataPart = StoragePart | "app";

const storageParts = Object.keys(STORAGE_PARTS) as StoragePart[];

export const dataParts: readonly DataPart[] = [...storageParts, "app"];

// Workbox's name for it, the scope follows.
const PRECACHE = "workbox-precache";

type RemovableStore = Pick<Storage, "removeItem" | "clear">;

// Removed, not written empty: that works on a full or broken storage, too.
export function deleteData(parts: readonly DataPart[], store?: RemovableStore): boolean {
  try {
    const target = store ?? globalThis.localStorage;
    if (storageParts.every((part) => parts.includes(part))) {
      // The panels' widths and the language go along although no part names them:
      // this is the way out of a broken storage, sparing keys a risk (user decision).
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

async function urlsIn(cache: string): Promise<string[]> {
  try {
    return (await (await caches.open(cache)).keys()).map((request) => request.url);
  } catch {
    return [];
  }
}

export async function deleteAppFiles(): Promise<void> {
  let registrations: readonly ServiceWorkerRegistration[] = [];
  try {
    registrations = (await globalThis.navigator?.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(registrations.map((registration) => registration.unregister()));
  } catch {}
  try {
    if (!globalThis.caches) return;
    const keys = await caches.keys();
    const cache = keys.find((key) => key.startsWith(PRECACHE));
    const urls = cache ? await urlsIn(cache) : [];
    await Promise.all(keys.map((key) => caches.delete(key)));
    if (urls.length === 0) return;
    // Another tab keeps the worker alive, and it fills its cache only when installed.
    for (const { active } of registrations) {
      active?.postMessage({ type: "zeiteisen:refill", cache, urls });
    }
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
