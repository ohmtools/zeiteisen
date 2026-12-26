import { hasUnstored } from "./stored";

const FIELD =
  "input:not([type=checkbox], [type=radio], [type=button]), textarea, [contenteditable]";
/** The shell makes its header `inert` below whatever covers it. */
const OPEN =
  "header[inert], [role=dialog], [role=alertdialog], [role=menu], [role=listbox]";

const holds: (() => boolean)[] = [];
/** For what only a late part knows of */
export const holdRestWhile = (isHeld: () => boolean) => void holds.push(isHeld);

/**
 * Whether the page may be loaded anew by itself: everything is stored, nobody types, nothing is open above
 * the grid and nothing can be taken back.
 */
export const isAtRest = () =>
  !hasUnstored() &&
  !document.activeElement?.matches(FIELD) &&
  !document.querySelector(OPEN) &&
  !holds.some((isHeld) => isHeld());
