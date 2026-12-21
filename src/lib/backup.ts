import { emptyCatalogCache } from "@/lib/primitives/catalog";
import {
  getBackupFile,
  loadBackup,
  parseBackupFile,
  saveBackup,
  saveCatalogCache,
  type Backup,
} from "@/lib/primitives/storage";
import { dayStamp, downloadText } from "@/lib/download";

export function downloadBackup(now = new Date()): void {
  downloadText(
    `zeiteisen-${dayStamp(now)}.backup`,
    JSON.stringify(getBackupFile(loadBackup()), null, 2),
  );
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
  if (!saveBackup(backup)) {
    saveBackup(before);
    return false;
  }
  if (otherCatalog) saveCatalogCache(emptyCatalogCache);
  location.reload();
  return true;
}
