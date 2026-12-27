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
import { forgetAppFiles, isServerThere } from "~/lib/start/app-files";
import { CATALOG, CATALOG_URL, DATES, SOURCES } from "~/lib/storage";

import { holdStill, startAnew } from "./start-anew";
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
  holdStill();
  startAnew();
  return true;
}

/** They go with its address, as with every change of it. */
function hasDatesOfOwnCatalog() {
  const { dates, datesManual } = SOURCES.read(heldText(SOURCES.key));
  const address = CATALOG_URL.read(heldText(CATALOG_URL.key));
  return address !== null && dates !== null && !datesManual;
}

/** `refused`, `noServer`: all is as it was. */
export type Removed = "done" | "refused" | "noServer" | "unstored";

/**
 * Deletes these parts and starts the app anew; from the press on nothing can be used. `noServer`: it could not
 * bring the app's files again. `unstored`: they are gone, but the app goes on, as a change that the browser had
 * refused still finds no room and would be lost.
 */
export async function remove(parts: ReadonlySet<Part>): Promise<Removed> {
  const letGo = holdStill();
  const removed = await removeAll(parts);
  if (removed === "done") startAnew();
  else letGo();
  return removed;
}

async function removeAll(parts: ReadonlySet<Part>): Promise<Removed> {
  const home = new URL(import.meta.env.BASE_URL, location.href).href;
  if (parts.has("appFiles") && !(await isServerThere(home))) return "noServer";
  const keys = keysOf(parts, Object.keys(allTexts()));
  if (parts.has("settings") && hasDatesOfOwnCatalog())
    keys.push(DATES.key, SOURCES.key);
  if (!storeTogether(Object.fromEntries(keys.map((key) => [key, null]))))
    return "refused";
  const isAllStored = storeHeld(keys);
  if (!isAllStored) {
    takeStored(keys);
    tellReplaced(keys);
  } else if (keys.length) closeStorage(keys);
  if (hasCopies(parts)) void forgetCopies();
  if (parts.has("appFiles")) await forgetAppFiles(home);
  return isAllStored ? "done" : "unstored";
}
