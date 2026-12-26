import { canHaveFocus } from "~/lib/ohmtools/controls";
import { focusQuietly } from "~/lib/ohmtools/last-used";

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
