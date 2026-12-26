import { type Accessor, createMemo, createSignal } from "solid-js";

import { type Day, type Moment, weekAround } from "~/lib/days";
import { type Filter, gridOf } from "~/lib/grid/grid";
import { type Column, COLUMNS } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { eventsIn, freeColumns } from "~/lib/time/events";
import { openingView, todayIn, type View } from "~/lib/time/opening";
import { isOpening, type Pick, picked, placeAt } from "~/lib/time/picks";

/** What the grid shows. Nothing of it is stored: every start is fresh. */
export function createPlan(options: {
  now: Accessor<Moment>;
  semester: Accessor<Semester | null>;
  timetables: Accessor<Timetable[]>;
}) {
  const { now, semester, timetables } = options;

  const [chosen, setChosen] = createSignal<View>();
  // The first dates decide, also when the catalog brings them late: later ones find somebody leafing.
  const opened = createMemo<View | undefined>(
    (before) =>
      before ?? (semester() ? openingView(now().day, semester()) : undefined),
  );
  const view = createMemo(() => chosen() ?? opened() ?? "general");

  const [pick, setPick] = createSignal<Pick | null>(null);
  const place = createMemo(() => placeAt(pick(), now()));
  const week = createMemo(() => place().week);
  const column = createMemo(() => place().column);
  const days = createMemo(() => weekAround(week()));
  /** "Allgemein" is no week: nothing lies in it, nothing is free. */
  const semesterShown = () => (view() === "week" ? semester() : null);

  const [filter, setFilter] = createSignal<Filter>("all");

  return {
    view,
    /** The Monday of the week, also while "Allgemein" is shown */
    week,
    /** Monday to Sunday of that week */
    days,
    /** The one of a column; `undefined`: "Sonstige" has two, "Allgemein" none */
    dayOf: (column: Column) =>
      view() === "week" && column !== "other"
        ? days()[COLUMNS.indexOf(column)]
        : undefined,
    /** The one day that a phone shows */
    column,
    /** By column; none in "Allgemein" */
    events: createMemo(() => eventsIn(days(), semesterShown())),
    /** The columns without lectures; none in "Allgemein" */
    free: createMemo(() => freeColumns(days(), semesterShown())),
    /** Of "Allgemein" */
    filter,
    setFilter,
    /** The column of today, `null` where it is not shown */
    today: createMemo(() =>
      view() === "week" ? todayIn(week(), now().day) : null,
    ),
    /** What stands where, before `blocksOf` lays out a column */
    grid: createMemo(() =>
      gridOf(
        timetables(),
        view() === "week"
          ? { view: "week", week: week(), semester: semester() }
          : { view: "general", filter: filter() },
      ),
    ),
    /** What is not named stays: a day picked goes along into another week. */
    goTo: (to: { view?: View; week?: Day; column?: Column }) => {
      if (to.view) setChosen(to.view);
      if (to.week || to.column) setPick((before) => picked(before, now(), to));
    },
    goToToday: () => void setPick(null),
    /** Whether `goToToday` would change something: where one day is shown, that one counts, too. */
    isMoved: (isOneDay: boolean) => !isOpening(place(), now(), isOneDay),
  };
}

export type Plan = ReturnType<typeof createPlan>;
