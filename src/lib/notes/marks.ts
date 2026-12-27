import type { Meeting } from "~/lib/grid/grid";
import type { Lead } from "./leads";
import { type ClassLink, spelled } from "./link";
import { isEveryDate, labelFor, namesDate } from "./means";
import { type Line, type Piece, startsOf } from "./read";

/** Of the grid: in "Allgemein" only links to every date count. */
export type View = "week" | "general";

type Means = (meeting: Meeting) => boolean;

export function isMeant(link: ClassLink, meeting: Meeting, view: View) {
  const { lesson, dates, start } = meeting;
  if (!labelFor(link, lesson)) return false;
  // Nobody knows when a weekly class on "other" is held, so no link finds it.
  const { when } = lesson;
  return view === "general"
    ? isEveryDate(link) && (when.rhythm === "I" || when.column !== "other")
    : dates.some((day) => namesDate(link, { day, start }));
}

/** Whether any of the links means a block. It runs at every key: each block is compared with links of its name alone. */
export function meansAny(links: ClassLink[], view: View): Means {
  const byName = new Map<string, Set<ClassLink>>();
  for (const link of links)
    for (const { name } of link.readings) {
      const key = spelled(name);
      const same = byName.get(key) ?? new Set();
      byName.set(key, same.add(link));
    }
  return (meeting) =>
    [...(byName.get(spelled(meeting.lesson.name)) ?? [])].some((link) =>
      isMeant(link, meeting, view),
    );
}

/** A line of the notes as the details of a class say it */
export interface Mention {
  /** Where the line begins in the notes */
  from: number;
  /** Without the link that means the class: the details say themselves which it is. */
  text: string;
  /** The one above the line */
  heading?: string;
  task?: "open" | "done";
}

const oneLine = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/ (?=[.,;:!?)\]])/g, "")
    .trim();

/** What a line says without its marks: links by their words, those to classes by their label */
export const plainText = ({ pieces }: Line, leftOut?: Piece) =>
  oneLine(
    pieces
      .filter((piece) => piece !== leftOut)
      .map((piece) => (piece.kind === "class" ? piece.link.label : piece.shows))
      .join(""),
  );

/** The lines that mention a block, each once */
export function mentionsOf(
  lines: Line[],
  meeting: Meeting,
  view: View,
): Mention[] {
  const starts = startsOf(lines);
  let heading = "";
  return lines.flatMap((line, i): Mention[] => {
    const above = heading;
    const { pieces, task, isHeading } = line;
    if (isHeading) heading = plainText(line);
    const link = pieces.find(
      (piece) => piece.kind === "class" && isMeant(piece.link, meeting, view),
    );
    if (!link) return [];
    return [
      {
        from: starts[i],
        text: plainText(line, link),
        ...(above && !isHeading && { heading: above }),
        ...(task && { task: task.isDone ? "done" : "open" }),
      },
    ];
  });
}

/** Whether a block is the very date that a link leads to */
export const isDateOf =
  ({ held, date }: Extract<Lead, { kind: "found" }>) =>
  (meeting: Meeting) =>
    meeting.timetable === held.timetable &&
    meeting.place === held.place &&
    meeting.start === date.start &&
    meeting.dates.includes(date.day);

/** Whether the grid may stay as it is: the date is on the screen, in "Allgemein" any block that is meant */
export const isOnScreen = (
  link: ClassLink,
  lead: Extract<Lead, { kind: "found" }>,
  onScreen: Meeting[],
  view: View,
) =>
  onScreen.some(
    view === "general"
      ? (meeting) => isMeant(link, meeting, view)
      : isDateOf(lead),
  );
