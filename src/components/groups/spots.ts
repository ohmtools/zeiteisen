import { createEffect, createMemo } from "solid-js";

import { canHaveFocus } from "~/lib/ohmtools/controls";
import { focusQuietly, lastUsed } from "~/lib/ohmtools/last-used";
import { useApp } from "~/state/app";

/** Names of what the focus goes back to, on it as `data-spot`: it may stand elsewhere by then, or be built anew. */
export const spots = {
  category: (timetable: string, size: number | null) =>
    `category ${size} ${timetable}`,
  manage: (timetable: string) => `manage ${timetable}`,
  subject: (key: string) => `subject ${key}`,
  /** By its place in the open timetable */
  pen: (place: number) => `pen ${place}`,
};

/** Around what the panel shows */
export const GROUPS = "[data-groups]";

/** Focuses the first of these that is there, else the panel: never the page. */
export function focusInGroups(...wanted: string[]) {
  // After a popup that closes just now, which gives the focus back itself.
  queueMicrotask(() => {
    const panel = document.querySelector(GROUPS);
    if (!panel) return;
    const there = [...panel.querySelectorAll<HTMLElement>("[data-spot]")];
    const spot = wanted
      .map((name) => there.find(({ dataset }) => dataset.spot === name))
      .find((one) => one && canHaveFocus(one));
    if (spot) {
      focusQuietly(spot);
      spot.scrollIntoView({ block: "nearest" });
    } else {
      const all = panel.closest<HTMLElement>("[data-cover-scroller]");
      if (all) focusQuietly(all);
    }
  });
}

const isInPanel = (one: Element | null | undefined) =>
  !!one?.closest("[data-cover]")?.querySelector(GROUPS);

/** Another tab may take away or lock what a popup was opened from: the panel has the focus then. */
export function keepFocusInGroups() {
  const { open } = useApp();
  const opener = createMemo<HTMLElement | undefined>((before) => {
    if (!open.popup()) return undefined;
    const [used] = lastUsed();
    return before ?? (isInPanel(used) ? used : undefined);
  });
  createEffect(opener, (now, before) => {
    if (now || !before) return;
    // Later than the popup, which gives the focus back itself.
    setTimeout(() => {
      if (!canHaveFocus(before) && !isInPanel(document.activeElement))
        focusInGroups();
    });
  });
}
