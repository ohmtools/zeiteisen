import { emptyCatalogCache } from "@/lib/primitives/catalog";
import {
  ACTIVE_KEY,
  CATALOG_MODE_KEY,
  CATALOG_URL_KEY,
  DATES_KEY,
  DEGREES_KEY,
  getBackupFile,
  loadBackup,
  LOCATIONS_KEY,
  NOTES_KEY,
  parseBackupFile,
  PROFILES_KEY,
  saveBackup,
  saveCatalogCache,
  SOURCES_KEY,
  type Backup,
} from "@/lib/primitives/storage";
import { dropCatalogResponses } from "@/lib/catalog";
import { dayStamp, downloadText } from "@/lib/download";
import { setLeaving } from "@/lib/refresh";

// The settings pass what the app holds: after a refused write only the app has the
// change. The error screen has nothing but storage.
export function downloadBackup(backup: Backup = loadBackup(), now = new Date()): void {
  downloadText(`zeiteisen-${dayStamp(now)}.backup`, JSON.stringify(getBackupFile(backup), null, 2));
}

export async function readBackupFile(file: File): Promise<Backup | null> {
  try {
    return parseBackupFile(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}

const BACKUP_KEYS = [
  PROFILES_KEY,
  ACTIVE_KEY,
  DATES_KEY,
  LOCATIONS_KEY,
  DEGREES_KEY,
  SOURCES_KEY,
  CATALOG_MODE_KEY,
  CATALOG_URL_KEY,
  NOTES_KEY,
];

type Stored = readonly (readonly [key: string, text: string | null])[];

function storedTexts(): Stored | null {
  try {
    return BACKUP_KEYS.map((key) => [key, localStorage.getItem(key)] as const);
  } catch {
    return null;
  }
}

// As raw text, what shrinks before what grows: anything else may need more room
// than there was. No key goes on the way: another tab would read it as gone and
// save its defaults over the profiles.
function putBack(before: Stored): void {
  const changed = before
    .map(([key, text]) => ({ key, text, now: localStorage.getItem(key) }))
    .filter(({ text, now }) => now !== text)
    .map((one) => ({ ...one, growth: (one.text?.length ?? 0) - (one.now?.length ?? 0) }))
    .sort((a, b) => a.growth - b.growth);
  for (const { key, text } of changed) {
    if (text === null) {
      localStorage.removeItem(key);
      continue;
    }
    try {
      localStorage.setItem(key, text);
    } catch {
      // Another tab took the room: the rest still goes back.
    }
  }
}

export function restoreBackup(backup: Backup): boolean {
  const stored = storedTexts();
  const before = loadBackup();
  const otherCatalog = backup.catalogUrl !== before.catalogUrl || backup.catalogMode === "ignore";
  setLeaving(true);
  if (!saveBackup(backup)) {
    if (stored) putBack(stored);
    setLeaving(false);
    return false;
  }
  if (otherCatalog) {
    saveCatalogCache(emptyCatalogCache);
    void dropCatalogResponses();
  }
  location.reload();
  return true;
}
