import { refuseFile } from "~/components/refuse-file";
import { degreeProgramNameIn } from "~/lib/files/degree-names";
import {
  backwardEvents,
  readLocations,
  readModules,
  readSemester,
} from "~/lib/files/own-files";
import { pickFiles } from "~/lib/import/pick-files";
import { toast } from "~/lib/ohmtools/toasts";
import { DATES } from "~/lib/storage";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import model from "~/lib/texts/model.json";
import type { CatalogState } from "~/state/catalog";
import { language, textsOf } from "~/state/language";
import type { Open } from "~/state/open";
import type { OwnFiles } from "~/state/own-files";
import { heldText } from "~/state/stored";
import { OFFERED_FOR, undoAction } from "~/state/undo";

const text = textsOf({ ...data, ...common });
const sayModel = textsOf(model);

export async function loadDates(catalog: CatalogState) {
  const [{ name, text: content }] = await pickFiles(".json");
  const read = readSemester(content);
  if ("refusal" in read) return refuseFile(name, read.refusal);
  if (catalog.setOwnDates(read.value))
    toast.success(text("datesLoaded"), {
      description: text("ownFileNoUpdates"),
    });
  const backward = backwardEvents(read.value, language(), sayModel);
  if (backward.length)
    toast.warning(sayModel("backwardEvents"), {
      description: backward.join(", "),
    });
}

export async function takeCatalogDates(catalog: CatalogState) {
  const own = DATES.read(heldText(DATES.key));
  const done = await catalog.takeDates();
  if (done === "taken")
    toast.success(text("catalogDatesUpdated"), {
      duration: OFFERED_FOR,
      action: undoAction(() => {
        if (!own || catalog.sources().datesManual) return false;
        catalog.setOwnDates(own);
        return true;
      }),
    });
  else if (typeof done === "object")
    toast.error(text("catalogFileNotLoaded", { file: done.missing }));
}

export async function loadLocations(ownFiles: OwnFiles) {
  const [{ name, text: content }] = await pickFiles(".json");
  const read = readLocations(content);
  if ("refusal" in read) return refuseFile(name, read.refusal);
  if (ownFiles.setLocations(read.value))
    toast.success(text("locationsLoaded"), {
      description: text("ownFileNoUpdates"),
    });
}

export function takeCatalogLocations(ownFiles: OwnFiles) {
  const own = ownFiles.locations();
  if (own && ownFiles.setLocations(null))
    toast.success(text("catalogLocationsAgain"), {
      duration: OFFERED_FOR,
      action: undoAction(() => ownFiles.returnLocations(own)),
    });
}

/** What each is called is asked next. */
export async function loadDegreePrograms(open: Open) {
  const picked = await pickFiles(".degree", { several: true });
  const files = picked.flatMap(({ name, text }) => {
    const read = readModules(text);
    if ("value" in read)
      return [{ name: degreeProgramNameIn(name), modules: read.value }];
    refuseFile(name, read.refusal);
    return [];
  });
  if (files.length) open.show({ kind: "degreeProgramNames", files });
}
