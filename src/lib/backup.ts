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

export function restoreBackup(backup: Backup): boolean {
  const before = loadBackup();
  const otherCatalog = backup.catalogUrl !== before.catalogUrl || backup.catalogMode === "ignore";
  setLeaving(true);
  if (!saveBackup(backup)) {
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
