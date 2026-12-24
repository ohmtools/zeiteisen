const TAKES_LETTERS =
  "input, textarea, select, [role=dialog], [role=alertdialog], [role=menu], [role=listbox]";

export function isNotesShortcut(event: KeyboardEvent): boolean {
  if (event.key !== "n" && event.key !== "N") return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.isComposing || event.repeat || event.defaultPrevented) return false;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return true;
  return !target.isContentEditable && !target.closest(TAKES_LETTERS);
}
