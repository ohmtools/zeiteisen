import { writtenGroup } from "./model/groups";
import {
  type Dated,
  type Lesson,
  storedLesson,
  type Weekly,
} from "./model/lesson";
import type { SayModel } from "./model/naming";
import { columnText, timesText } from "./time/labels";
import type { SayLate } from "./time/say";
import { rhythmText } from "./time/when";

export interface Change {
  before: Lesson;
  after: Lesson;
}

/** Between two versions of a timetable, in the order of the new one */
export interface Differences {
  /** How many stay as they are */
  same: number;
  added: Lesson[];
  changed: Change[];
  removed: Lesson[];
}

/** All that a lesson says. An empty note is none. */
const contentOf = ({ note, ...lesson }: Lesson) =>
  JSON.stringify(storedLesson(note ? { ...lesson, note } : lesson));

/**
 * Where each lesson of the new version stood in the old one, `undefined` if it is new. Of several that
 * are the same each goes with one, from the front.
 */
export function formerPlaces(before: Lesson[], after: Lesson[]) {
  const places = new Map<string, number[]>();
  before.forEach((lesson, place) => {
    const content = contentOf(lesson);
    const same = places.get(content);
    if (same) same.push(place);
    else places.set(content, [place]);
  });
  return after.map((lesson) => places.get(contentOf(lesson))?.shift());
}

/** What a class keeps when it changes */
export const titleOf = ({ name, kinds, group }: Lesson) =>
  [name, kinds.join(", "), ...(group ? [writtenGroup(group)] : [])].join(" · ");

/** Those whose title no other one has, by it */
function singles(lessons: Lesson[]) {
  const all = new Map<string, Lesson | undefined>();
  for (const lesson of lessons) {
    const title = titleOf(lesson);
    all.set(title, all.has(title) ? undefined : lesson);
  }
  return all;
}

export function differencesOf(before: Lesson[], after: Lesson[]): Differences {
  const places = formerPlaces(before, after);
  const stayed = new Set(places);
  const old = before.filter((_, place) => !stayed.has(place));
  const fresh = after.filter((_, i) => places[i] === undefined);

  const oldSingles = singles(old);
  const changed = [...singles(fresh)].flatMap(([title, after]) => {
    const before = oldSingles.get(title);
    return before && after ? [{ before, after }] : [];
  });
  const isChanged = new Set(
    changed.flatMap(({ before, after }) => [before, after]),
  );
  return {
    same: after.length - fresh.length,
    added: fresh.filter((lesson) => !isChanged.has(lesson)),
    changed,
    removed: old.filter((lesson) => !isChanged.has(lesson)),
  };
}

/** Both in the language of the app: `lib/texts/model.json` and the late texts of the time */
export interface SayDifferences {
  model: SayModel;
  time: SayLate;
}

/** What is different in a changed class, a line for each thing */
export function linesOf({ before, after }: Change, say: SayDifferences) {
  const lines: string[] = [];
  const compare = (
    from: string,
    to: string,
    key: Parameters<SayModel>[0] = "changedFromTo",
  ) => {
    if (from !== to)
      lines.push(say.model(key, { from: from || "–", to: to || "–" }));
  };
  const rhythmOf = ({ rhythm }: Weekly | Dated) =>
    rhythmText(rhythm, say.time) ??
    say.time(rhythm === "I" ? "repeatsOnDates" : "repeatsWeekly");

  const [old, now] = [before.when, after.when];
  compare(rhythmOf(old), rhythmOf(now));
  if (old.rhythm !== "I" && now.rhythm !== "I") {
    compare(columnText(old.column, say.time), columnText(now.column, say.time));
    compare(timesText(old), timesText(now));
    compare(old.room, now.room, "changedRoom");
    compare(old.lecturer, now.lecturer, "changedLecturer");
  } else if (
    old.rhythm === now.rhythm &&
    JSON.stringify(storedLesson(before).repeat) !==
      JSON.stringify(storedLesson(after).repeat)
  )
    lines.push(say.model("changedDates"));

  if ((before.note ?? "") !== (after.note ?? ""))
    lines.push(say.model("changedNote"));
  if (before.isOnDemand !== after.isOnDemand)
    lines.push(say.model("changedOnDemand"));
  compare(
    before.degreeProgram ?? "",
    after.degreeProgram ?? "",
    "changedDegreeProgram",
  );
  return lines;
}
