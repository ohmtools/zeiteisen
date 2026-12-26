import { type Day, type Moment, mondayOf, weekdayOf } from "~/lib/days";
import type { Column } from "~/lib/model/lesson";
import { nextDay, openingColumn, openingWeek } from "./opening";

/** A week and a day of the grid that somebody went to */
export interface Pick {
  week: Day;
  /** None: the one of the clock */
  column: Column | null;
  at: Moment;
  /** When the opening week was left: another week keeps the day of that moment. */
  leftAt: Moment;
}

export interface Place {
  /** Its Monday */
  week: Day;
  /** The one day a phone shows */
  column: Column;
}

/** Whether the grid would not have moved on by itself since */
function holds({ week, at }: Pick, now: Moment) {
  const opening = openingWeek(now.day);
  if (openingWeek(at.day) !== opening) return false;
  if (week === opening) return nextDay(at) === nextDay(now);
  // A look back on a Sunday ends with it.
  return !(week < opening && weekdayOf(at.day) === 7 && now.day !== at.day);
}

export function placeAt(pick: Pick | null, now: Moment): Place {
  const opening = openingWeek(now.day);
  if (!pick || !holds(pick, now))
    return { week: opening, column: openingColumn(now) };
  const { week, column, leftAt } = pick;
  if (column) return { week, column };
  if (week === opening) return { week, column: openingColumn(now) };
  const isWeekEnding =
    weekdayOf(leftAt.day) === 7 && week === mondayOf(leftAt.day);
  return { week, column: isWeekEnding ? "other" : openingColumn(leftAt) };
}

/** Goes to a week, a day or both; a day picked before goes along as long as it holds. */
export function picked(
  before: Pick | null,
  now: Moment,
  to: Partial<Place>,
): Pick {
  const last = before && holds(before, now) ? before : null;
  const opening = openingWeek(now.day);
  return {
    week: to.week ?? last?.week ?? opening,
    column: to.column ?? last?.column ?? null,
    at: now,
    leftAt: last && last.week !== opening ? last.leftAt : now,
  };
}

/** Whether a fresh start would show the same: on a phone the day, too */
export function isOpening(place: Place, now: Moment, isOneDay: boolean) {
  return (
    place.week === openingWeek(now.day) &&
    (!isOneDay || place.column === openingColumn(now))
  );
}
