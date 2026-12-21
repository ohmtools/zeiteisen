import { emptyCatalogCache } from "@/lib/primitives/catalog";
import {
  getBackupFile,
  loadBackup,
  parseBackupFile,
  saveBackup,
  saveCatalogCache,
  type Backup,
} from "@/lib/primitives/storage";
import { dropCatalogResponses } from "@/lib/catalog";
import { dayStamp, downloadText } from "@/lib/download";
import { setLeaving } from "@/lib/refresh";

// The backup file of the footer's "Data" menu: everything on this device but
// the catalog cache, `zeiteisen-<date>.backup`. The app hands over what it
// holds: a change the browser refused to store is in there alone, and a backup
// is the way to keep it. Without it (the error screen), what storage holds.
export function downloadBackup(backup: Backup = loadBackup(), now = new Date()): void {
  downloadText(`zeiteisen-${dayStamp(now)}.backup`, JSON.stringify(getBackupFile(backup), null, 2));
}

// `null` for anything that is no complete backup: not JSON, or any part of it
// broken.
export async function readBackupFile(file: File): Promise<Backup | null> {
  try {
    return parseBackupFile(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}

// A restore replaces everything, and every hook read its state on the first
// render: write, then start the app again on the new data. `false` when the
// browser refused a write: then everything written is put back as it was, so
// the page (which stays as it is) and storage still agree. A backup reading
// another catalog, or none, drops the cached one, like switching the URL or
// to `ignore` in the settings does: its timetables, names and links would
// otherwise stay until the new catalog answers. The page runs on until the
// reload has fetched the new one, so no catalog refresh may land meanwhile
// (`setLeaving`).
export function restoreBackup(backup: Backup): boolean {
  const before = loadBackup();
  const otherCatalog = backup.catalogUrl !== before.catalogUrl || backup.catalogMode === "ignore";
  setLeaving(true);
  if (!saveBackup(backup)) {
    // Every key but the refused one was written. Twice, because the first
    // round writes the old profiles while the backup's bigger files and notes
    // are still stored, and may be refused itself; after it every other key is
    // back at its old size, and the old data fitted before.
    if (!saveBackup(before)) saveBackup(before);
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
