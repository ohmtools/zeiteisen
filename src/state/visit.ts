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
  createEffect(
    () => ({
      isFirst: isFirst(),
      isBare: bare(),
      hasPanel: panels.open().length > 0,
    }),
    ({ isFirst, isBare, hasPanel }, before) => {
      if (!before || isFirst === before.isFirst) return;
      // With its first timetable the app looks as at each start.
      const brings = !isBare && !hasPanel && currentStep() === "wide";
      // Panels flush, which an effect must not.
      queueMicrotask(() => {
        if (isFirst) panels.hideAll({ still: true });
        else if (brings) panels.show("notes", { still: true });
      });
    },
  );
  return isFirst;
}
