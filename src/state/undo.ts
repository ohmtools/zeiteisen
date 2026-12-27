import { toast } from "~/lib/ohmtools/toasts";
import common from "~/lib/texts/common.json";

import { textsOf } from "./language";

const text = textsOf(common);

/** How long a toast stays that offers to do something, in milliseconds */
export const OFFERED_FOR = 8000;

/** That something was replaced or removed. What the browser refused to store is not told as done, but can be undone, too. */
export function sayUndoable(
  title: string,
  { isStored, undo }: { isStored: boolean; undo: () => boolean },
) {
  const offer = { duration: OFFERED_FOR, action: undoAction(undo) };
  if (isStored) toast.success(title, offer);
  else toast(text("changedHereOnly"), offer);
}

/** The button of a toast for it; `undo` says whether it still could. */
export function undoAction(undo: () => boolean) {
  let isPressed = false;
  return {
    label: text("undo"),
    onAction: () => {
      // It can be pressed again while it moves out.
      if (isPressed) return;
      isPressed = true;
      if (!undo()) toast.warning(text("undoRefused"));
    },
  };
}
