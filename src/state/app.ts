import { createContext, createSignal, untrack, useContext } from "solid-js";

import type { Meeting } from "~/lib/grid/grid";
import { withoutReturns } from "~/lib/notes/returns";
import { DATES, NOTES } from "~/lib/storage";

import { createClock } from "./clock";
import type { Later } from "./later";
import { createOpen } from "./open";
import { createPlan } from "./plan";
import { createProfiles } from "./profiles";
import { createStored } from "./stored";
import { createFirstVisit, startsFirst } from "./visit";

/** Some of the classes in the grid */
export type Some = (meeting: Meeting) => boolean;
const none: Some = () => false;

function createSome() {
  const [some, setSome] = createSignal<Some>(() => none);
  /** Without any: none of them */
  return [some, (next: Some = none) => void setSome(() => next)] as const;
}

/** What the parts of the app share: one of it, made by `App` */
export function createApp() {
  const now = createClock();
  const profiles = createProfiles();
  /** Stored together with whose they are: `changeTogether(app.dates.step(…), …)` */
  const dates = createStored(DATES);
  const semester = dates.value;
  const notes = createStored({
    ...NOTES,
    read: (text) => withoutReturns(NOTES.read(text)),
  });
  const plan = createPlan({
    now,
    semester,
    timetables: () => profiles.open().timetables,
  });
  const open = createOpen({
    isFirstVisit: untrack(() => startsFirst(profiles.all(), notes.value())),
    profiles: profiles.all,
    shown: () => ({
      page: { view: plan.view(), week: plan.week() },
      grid: plan.grid(),
    }),
  });

  const isFirstVisit = createFirstVisit({
    profiles: profiles.all,
    notes: notes.value,
    panels: open.panels,
  });

  const [lit, light] = createSome();
  const [dimmed, dim] = createSome();
  const [later, setLater] = createSignal<Later>();
  return {
    now,
    profiles,
    dates,
    semester,
    /** Only the text: what can be done with it is in `later()`. */
    notes,
    plan,
    open,
    isFirstVisit,
    /** Those that the notes mention */
    marks: (): Some => later()?.notes.isMentioned() ?? none,
    /** A link of the notes has led there. */
    lit,
    light,
    /** Another group is under the mouse in the panel. */
    dimmed,
    dim,
    /** What `Later` adds, `undefined` until it is there */
    later,
    setLater: (later: Later) => void setLater(() => later),
  };
}

export type App = ReturnType<typeof createApp>;

export const AppContext = createContext<App>();
export const useApp = () => useContext(AppContext);
