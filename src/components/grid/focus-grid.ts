import { focusQuietly } from "~/lib/ohmtools/last-used";

/** So that Tab goes on in the grid. Alone here, for the first load */
export function focusGrid() {
  const grid = document.querySelector<HTMLElement>("[data-grid]");
  if (grid) focusQuietly(grid);
}
