import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";

import {
  type CategoryPlace,
  type GroupPlace,
  isPartOf,
  isStillThere,
} from "~/lib/groups/places";
import type { Entry } from "~/lib/model/profile";
import { createStep } from "~/lib/ohmtools/steps";
import { withEntries } from "~/lib/profiles/held";

import type { Some } from "./app";
import type { Open } from "./open";
import type { Profiles } from "./profiles";

/** How long a cell that something has led to lights up, in ms */
const SHOWN_FOR = 1600;

interface Shared {
  profiles: Pick<Profiles, "open" | "change">;
  open: Pick<Open, "panels">;
  dim: (some?: Some) => void;
}

/** What the panel "Gruppen" shows, and what a press in there does */
export function createPicks({ profiles, open, dim }: Shared) {
  const step = createStep();
  const isOpen = createMemo(() => open.panels.isOpen("groups"));

  /** Stays through a closed panel. Once the open profile has none like it, it is closed for good. */
  const [category, setCategory] = createSignal<CategoryPlace | undefined>(
    (now) => {
      const { timetables } = profiles.open();
      return now && isStillThere(now, timetables) ? now : undefined;
    },
  );
  // Closing the panel ends both: what goes sends no "leave".
  const [dimsCategory, setDimsCategory] = createSignal<boolean>(
    (now) => isOpen() && now === true,
  );
  const [pointed, setPointed] = createSignal<GroupPlace | undefined>((now) =>
    isOpen() ? now : undefined,
  );
  const standsOut = createMemo(() =>
    step() === "wide" && isOpen()
      ? (pointed() ?? (dimsCategory() ? category() : undefined))
      : undefined,
  );
  createEffect(standsOut, (place) =>
    dim(place && ((meeting) => !isPartOf(meeting, place))),
  );

  const [shown, setShown] = createSignal<
    (GroupPlace & { isAtOnce: boolean }) | undefined
  >();
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  return {
    category,
    openCategory: (place: CategoryPlace) => {
      setCategory(() => place);
      setDimsCategory(true);
    },
    closeCategory: () => void setCategory(undefined),

    /** A group whose classes stand out in the grid: it is under the mouse or has the keyboard's focus. */
    point: (place: GroupPlace | undefined) => void setPointed(() => place),

    /** Opens the panel where this group is in sight, and lights it up. */
    show(place: GroupPlace) {
      const now = category();
      const isInCategory =
        now !== undefined &&
        now.timetable === place.timetable &&
        now.size === place.group?.category;
      if (now && !isInCategory) setCategory(undefined);
      setShown({
        ...place,
        isAtOnce: !isOpen() || (now !== undefined && !isInCategory),
      });
      clearTimeout(timer);
      timer = setTimeout(() => setShown(undefined), SHOWN_FOR);
      open.panels.show("groups");
    },
    shown,

    /** Of a timetable of the open profile */
    change: (timetable: string, next: (entries: Entry[]) => Entry[]) =>
      profiles.change((profile) =>
        withEntries(profile, ({ name, entries }) =>
          name === timetable ? next(entries) : entries,
        ),
      ),
  };
}

export type Picks = ReturnType<typeof createPicks>;
