import { flush } from "solid-js";

import type { Meeting } from "~/lib/grid/grid";
import { COLUMNS } from "~/lib/model/lesson";
import { focusQuietly, lastUsedIn } from "~/lib/ohmtools/last-used";
import type { App } from "~/state/app";
import { focusGrid } from "./focus-grid";
import { shownBlocks } from "./shown-blocks";

export const elementOf = (some: (meeting: Meeting) => boolean) =>
  shownBlocks().find(({ meetings }) => meetings.some(some))?.element;

/** What was used last in the grid or beside it, else the grid */
export function returnToGrid() {
  const main = document.querySelector<HTMLElement>("main")!;
  const last = lastUsedIn(main);
  if (last) focusQuietly(last);
  else focusGrid();
}

/** The block of a class, on whichever day of what is shown; the grid if there is none */
export function focusLesson(
  { plan }: App,
  at?: { timetable: string; place: number },
) {
  const isIt = ({ timetable, place }: Meeting) =>
    timetable === at?.timetable && place === at.place;
  const { columns } = plan.grid();
  const column = COLUMNS.find((column) => columns[column].some(isIt));
  if (!column) return focusGrid();
  if (!elementOf(isIt)) {
    plan.goTo({ column });
    flush();
  }
  const block = elementOf(isIt);
  block?.scrollIntoView({ block: "nearest" });
  if (block) focusQuietly(block);
}
