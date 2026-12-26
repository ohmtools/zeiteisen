import { opensKeyboard } from "~/lib/ohmtools/controls";
import { focusQuietly, lastUsedIn, topmost } from "~/lib/ohmtools/last-used";
import { currentStep } from "~/lib/ohmtools/steps";

/** Whether a key asks for the notes: nobody types, picks from a list or has a popup open. */
export function asksForNotes(event: KeyboardEvent) {
  const { key, target } = event;
  if (key !== "n" && key !== "N") return false;
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  if (event.repeat || event.keyCode === 229 || event.defaultPrevented)
    return false;
  const isTaken =
    target instanceof Element &&
    (opensKeyboard(target) || target.closest("[role=menu], [role=listbox]"));
  return (
    !isTaken &&
    currentStep() !== "narrow" &&
    !topmost()?.matches("[data-popup]")
  );
}

/** What was used last in the grid, else the grid itself */
export function focusGrid() {
  const main = document.querySelector<HTMLElement>("main")!;
  const grid = main.querySelector<HTMLElement>("[data-grid]");
  focusQuietly(lastUsedIn(main) ?? grid ?? main);
}
