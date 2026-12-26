import type { Day } from "~/lib/days";
import type { Column, Dated, Lesson, Slot, Weekly } from "~/lib/model/lesson";
import { COLUMNS } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { occurrencesIn, weekOf } from "~/lib/time/occurrences";
import { SHORTEST } from "./lanes";
import { isInHours } from "./places";

/** Of "Allgemein": hides the classes of the other calendar weeks */
export type Filter = "all" | "even" | "odd";

/** A class in the shown week, or once in "Allgemein": what a block stands for */
export interface Meeting extends Slot {
  /** Timetable, place and number, for names and groups repeat in real timetables */
  id: string;
  timetable: string;
  /** In the timetable's list of entries */
  place: number;
  lesson: Lesson;
  /** Where it stands: "other" for what lies outside the hours, too */
  column: Column;
  /**
   * The day in the shown week, none for a weekly class on "other". In "Allgemein" the listed days
   * that have place and times in common, none for a weekly class.
   */
  dates: Day[];
}

export interface Grid {
  /** The days as listed: `blocksOf` sorts them. "other" in the order in which it is shown */
  columns: Record<Column, Meeting[]>;
  /** The minutes that the height of an hour goes by, `null` without a class in the hours */
  shortest: number | null;
}

export type Shown =
  | {
      view: "week";
      /** Its Monday */
      week: Day;
      semester: Semester | null;
    }
  | { view: "general"; filter: Filter };

type Found = Slot & Pick<Meeting, "column" | "dates">;

const inWeek = (monday: Day, semester: Semester | null) => {
  const week = weekOf(monday, semester);
  return (when: Weekly | Dated): Found[] =>
    occurrencesIn(week, when).map(({ day, ...slot }) => ({
      ...slot,
      dates: day ? [day] : [],
    }));
};

const HIDDEN: Record<Filter, string | null> = {
  all: null,
  even: "U",
  odd: "G",
};

const inGeneral =
  (filter: Filter) =>
  (when: Weekly | Dated): Found[] => {
    if (when.rhythm !== "I") {
      const { rhythm, ...slot } = when;
      if (rhythm === HIDDEN[filter]) return [];
      const isHalf = rhythm === "SH1" || rhythm === "SH2";
      return [{ ...slot, column: isHalf ? "other" : slot.column, dates: [] }];
    }
    const found = new Map<string, Found>();
    for (const { day, ...slot } of when.dates) {
      const key = JSON.stringify(slot);
      const same = found.get(key);
      if (same) same.dates.push(day);
      else found.set(key, { ...slot, column: "other", dates: [day] });
    }
    return [...found.values()];
  };

/** Weekly classes by weekday, then dates by the first one, so that the next exam comes first */
function byDate(one: Meeting, other: Meeting) {
  const [a, b] = [one, other].map(({ lesson: { when }, dates }) =>
    // A blank comes before every date.
    when.rhythm === "I" ? dates[0] : ` ${COLUMNS.indexOf(when.column)}`,
  );
  return (
    (a < b ? -1 : Number(a > b)) ||
    one.start - other.start ||
    one.end - other.end
  );
}

export function gridOf(timetables: Timetable[], shown: Shown): Grid {
  const find =
    shown.view === "week"
      ? inWeek(shown.week, shown.semester)
      : inGeneral(shown.filter);
  const columns: Grid["columns"] = {
    monday: [],
    tuesday: [],
    wednesday: [],
    thursday: [],
    friday: [],
    other: [],
  };
  let shortest = Infinity;
  const count = (column: Column, slot: Slot) => {
    if (column !== "other" && isInHours(slot))
      shortest = Math.min(shortest, Math.max(SHORTEST, slot.end - slot.start));
  };
  for (const { name, entries } of timetables)
    for (const [place, { lesson, isOn }] of entries.entries()) {
      if (!isOn) continue;
      const { when } = lesson;
      // Shown or not: the hours have to stay as high from week to week.
      if (when.rhythm !== "I") count(when.column, when);
      for (const [number, found] of find(when).entries()) {
        const column = isInHours(found) ? found.column : "other";
        count(column, found);
        columns[column].push({
          ...found,
          id: `${place}.${number} ${name}`,
          timetable: name,
          place,
          lesson,
          column,
        });
      }
    }
  columns.other.sort(byDate);
  return { columns, shortest: shortest === Infinity ? null : shortest };
}
