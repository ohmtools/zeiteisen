import { hasCopies, keysOf, type Part } from "~/lib/backup/parts";
import { forgetCopies } from "~/lib/catalog/worker";
import {
  allTexts,
  closeStorage,
  readText,
  storeTogether,
  tellReplaced,
} from "~/lib/device";
import { momentNow } from "~/lib/days";
import { type Backup, backupIn, rawBackup, textsOf } from "~/lib/files/backup";
import { backupFile, type SavedFile } from "~/lib/files/saved";
import { NOTHING } from "~/lib/model/catalog";
import { forgetAppFiles } from "~/lib/start/app-files";
import { CATALOG, CATALOG_URL } from "~/lib/storage";

import { heldText, storeHeld, takeStored } from "./stored";

/** Everything of the user's as this tab holds it, also what the browser refused to store */
export const heldBackup = (): SavedFile =>
  backupFile(backupIn(heldText), momentNow().day);

/** The same for an app that cannot start, with all that lies there and may be the reason */
export const brokenBackup = (): SavedFile => ({
  ...heldBackup(),
  text: rawBackup(heldText),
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
  const texts = textsOf(backup);
  const emptied = {
    ...texts,
    [CATALOG.key]: CATALOG.write(NOTHING),
  };
  // Together, for the room that the copies take. The backup counts also if they cannot be emptied.
  if (!(drops && storeTogether(emptied)) && !storeTogether(texts)) return false;
  if (drops) void forgetCopies();
  closeStorage(Object.keys(drops ? emptied : texts));
  location.reload();
  return true;
}

/**
 * Deletes these parts and starts the app anew. `refused`: all is as it was. `unstored`: they are gone, but the
 * app goes on, as a change that the browser had refused still finds no room and would be lost.
 */
export async function remove(
  parts: ReadonlySet<Part>,
): Promise<"done" | "refused" | "unstored"> {
  const keys = keysOf(parts, Object.keys(allTexts()));
  if (!storeTogether(Object.fromEntries(keys.map((key) => [key, null]))))
    return "refused";
  const isAllStored = storeHeld(keys);
  if (!isAllStored) {
    takeStored(keys);
    tellReplaced(keys);
  } else if (keys.length) closeStorage(keys);
  if (hasCopies(parts)) void forgetCopies();
  if (parts.has("appFiles"))
    await forgetAppFiles(new URL(import.meta.env.BASE_URL, location.href).href);
  if (!isAllStored) return "unstored";
  location.reload();
  return "done";
}
