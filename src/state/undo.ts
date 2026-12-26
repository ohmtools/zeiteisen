import { toast } from "~/lib/ohmtools/toasts";
import groups from "~/lib/texts/groups.json";

import { textsOf } from "./language";

const text = textsOf(groups);

/** How long a toast stays that offers to do something, in milliseconds */
export const OFFERED_FOR = 8000;

/** The button of a toast for it; `undo` says whether it still could. */
export const undoAction = (undo: () => boolean) => ({
  label: text("undo"),
  onAction: () => {
    if (!undo()) toast(text("undoRefused"));
  },
});
