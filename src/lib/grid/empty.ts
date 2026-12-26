import type { Profile } from "~/lib/model/profile";
import type { View } from "~/lib/time/opening";
import type { Grid } from "./grid";

/** Why there is nothing to see: a profile without timetables, one with every class off, a week without any */
export type Empty = "profile" | "allOff" | "week";

/** `null`: there is something, or a column says it by itself. */
export function emptyBecause(
  { timetables }: Pick<Profile, "timetables">,
  { view, grid }: { view: View; grid: Grid },
): Empty | null {
  if (!timetables.length) return "profile";
  const entries = timetables.flatMap(({ entries }) => entries);
  if (entries.length && !entries.some(({ isOn }) => isOn)) return "allOff";
  const isShown = Object.values(grid.columns).some(({ length }) => length);
  return view === "week" && !isShown ? "week" : null;
}
