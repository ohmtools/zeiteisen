import { hasCopies, keysOf, type Part } from "~/lib/backup/parts";
import {
  allTexts,
  closeStorage,
  readText,
  storeText,
  storeTogether,
} from "~/lib/device";
import { momentNow } from "~/lib/days";
import { type Backup, backupIn, rawBackup, textsOf } from "~/lib/files/backup";
import { backupFile, type SavedFile } from "~/lib/files/saved";
import { CATALOG, CATALOG_URL } from "~/lib/storage";

import { heldText } from "./stored";

/** Everything of the user's as this tab holds it, also what the browser refused to store */
export const heldBackup = (): SavedFile =>
  backupFile(backupIn(heldText), momentNow().day);

/** The same for an app that cannot start, with all that lies there and may be the reason */
export const brokenBackup = (): SavedFile => ({
  ...heldBackup(),
  text: rawBackup(heldText),
});

/** Whatever caches and worker do: the page is loaded anew all the same. */
const attempt = async (work: () => Promise<unknown>) => {
  try {
    await work();
  } catch {
    // The next start works without that.
  }
};

/** What the service worker keeps of the catalog */
const forgetCopies = () => attempt(() => caches.delete("catalog"));

const forgetAppFiles = () =>
  attempt(async () => {
    for (const registration of await navigator.serviceWorker.getRegistrations())
      await attempt(() => registration.unregister());
    for (const name of await caches.keys())
      await attempt(() => caches.delete(name));
  });

/** The copies of another catalog than the backup's are of no use to it. */
const dropsCopies = ({ catalogMode, catalogUrl }: Backup) =>
  catalogMode === "ignore" ||
  catalogUrl !== CATALOG_URL.read(readText(CATALOG_URL.key));

/**
 * Puts a backup in the place of everything and starts the app anew. `false`: the browser refused, and all
 * is, text for text, as it was.
 */
export function restore(backup: Backup): boolean {
  const drops = dropsCopies(backup);
  if (!storeTogether(textsOf(backup))) return false;
  if (drops) {
    storeText(CATALOG.key, CATALOG.write({ index: null, files: {} }));
    void forgetCopies();
  }
  closeStorage();
  location.reload();
  return true;
}

/** Deletes these parts and starts the app anew. `false`: the browser refused, and all is as it was. */
export async function remove(parts: ReadonlySet<Part>): Promise<boolean> {
  const keys = keysOf(parts, Object.keys(allTexts()));
  if (!storeTogether(Object.fromEntries(keys.map((key) => [key, null]))))
    return false;
  if (keys.length) closeStorage();
  if (hasCopies(parts)) void forgetCopies();
  if (parts.has("appFiles")) await forgetAppFiles();
  location.reload();
  return true;
}
