import { toast } from "~/lib/ohmtools/toasts";

import { hasUnstored } from "./stored";

/** The toast that offers a new version */
export const UPDATE = "update";

const FIELD =
  "input:not([type=checkbox], [type=radio], [type=button]), textarea, [contenteditable]";
/** The shell makes its header `inert` below whatever covers it. */
const OPEN =
  "header[inert], [role=dialog], [role=alertdialog], [role=menu], [role=listbox]";

/**
 * Whether the page may be loaded anew by itself: everything is stored, nobody types, nothing is open above
 * the grid and nothing can be taken back.
 */
export const isAtRest = () =>
  !hasUnstored() &&
  !document.activeElement?.matches(FIELD) &&
  !document.querySelector(OPEN) &&
  !toast.toasts().some(({ id, action }) => action && id !== UPDATE);
