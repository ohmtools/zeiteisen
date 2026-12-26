import { type Accessor, createEffect, createMemo } from "solid-js";

import type { Profile } from "~/lib/model/profile";
import type { Panels } from "~/lib/ohmtools/open-state";
import { currentStep } from "~/lib/ohmtools/steps";

import type { PanelName } from "./open";

/** One empty profile, whatever its name is */
const isBare = ([one, second]: Profile[]) =>
  !second && !one.isLocked && !one.timetables.length;

export const startsFirst = (profiles: Profile[], notes: string) =>
  isBare(profiles) && !notes;

/** Whether the app shows its welcome in place of the grid. What was opened for the one closes for the other. */
export function createFirstVisit(app: {
  profiles: Accessor<Profile[]>;
  notes: Accessor<string>;
  panels: Pick<Panels<PanelName>, "open" | "isOpen" | "show" | "hideAll">;
}): Accessor<boolean> {
  const { profiles, notes, panels } = app;
  const bare = createMemo(() => isBare(profiles()));
  const visit = createMemo<{ isBare: boolean; isFirst: boolean }>((before) => {
    if (!bare()) return { isBare: false, isFirst: false };
    // Who writes notes has the panel below the cursor: all stays until it is closed.
    if (before?.isBare && panels.isOpen("notes")) return before;
    return { isBare: true, isFirst: !notes() };
  });
  const isFirst = createMemo(() => visit().isFirst);
  createEffect(isFirst, (isFirst, before) => {
    if (before === undefined) return;
    if (isFirst) return panels.hideAll({ still: true });
    // With its first timetable the app looks as at each start.
    const isAlone = !panels.open().length && !bare();
    if (isAlone && currentStep() === "wide")
      panels.show("notes", { still: true });
  });
  return isFirst;
}
