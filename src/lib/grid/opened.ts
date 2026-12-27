import type { Day } from "~/lib/days";
import { type Column, sameLesson } from "~/lib/model/lesson";
import type { SemesterEvent } from "~/lib/model/semester";
import type { View } from "~/lib/time/opening";
import type { Grid, Meeting } from "./grid";

/** What the grid shows. A week counts in the week view alone. */
export interface Page {
  view: View;
  week: Day;
}

/** Where the pointer pressed and the popup hangs. `null`: it hangs at the element. */
export type PressedAt = { x: number; y: number } | null;

/** A block's classes: the details of the picked one or, without it, the list of them */
export interface OpenDetails {
  kind: "details";
  page: Page;
  /** The id of its first class as it was opened: the block carries it in the document. */
  block: string;
  meetings: Meeting[];
  picked: Meeting | null;
  at: PressedAt;
}

/** The events of a chip in the all-day row */
export interface OpenAllDay {
  kind: "allDay";
  page: Page;
  columns: Column[];
  at: PressedAt;
}

/** What the grid shows just now */
export interface OnGrid {
  page: Page;
  grid: Grid;
  events: Record<Column, SemesterEvent[]>;
}

const isSamePage = (one: Page, other: Page) =>
  one.view === other.view &&
  (one.view === "general" || one.week === other.week);

/**
 * What was opened on the grid as it is now. `undefined`: it is gone, also if the next class of the timetable has
 * taken its place.
 */
export function stillOpen<Open extends OpenDetails | OpenAllDay>(
  open: Open,
  { page, grid, events }: OnGrid,
): Open | undefined {
  if (!isSamePage(open.page, page)) return undefined;
  if (open.kind === "allDay")
    return events[open.columns[0]].length ? open : undefined;
  const shown = new Map(
    Object.values(grid.columns)
      .flat()
      .map((meeting) => [meeting.id, meeting]),
  );
  const nowOf = ({ id, lesson }: Meeting) => {
    const meeting = shown.get(id);
    return meeting && sameLesson(meeting.lesson, lesson) ? [meeting] : [];
  };
  const meetings = open.meetings.flatMap(nowOf);
  const [picked = null] = open.picked ? nowOf(open.picked) : [];
  const isGone = open.picked ? !picked : !meetings.length;
  return isGone ? undefined : { ...open, meetings, picked };
}
