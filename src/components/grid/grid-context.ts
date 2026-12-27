import { makeEventListener } from "@solid-primitives/event-listener";
import { createMediaQuery } from "@solid-primitives/media";
import {
  createContext,
  createMemo,
  createSignal,
  flush,
  useContext,
} from "solid-js";

import type { Meeting } from "~/lib/grid/grid";
import type { Block } from "~/lib/grid/lanes";
import type { OpenAllDay, OpenDetails, Page } from "~/lib/grid/opened";
import { HOUR_COUNT, hourHeight } from "~/lib/grid/places";
import { type Column, COLUMNS, type Lesson } from "~/lib/model/lesson";
import { composed } from "~/lib/model/names";
import { createStep, QUERIES } from "~/lib/ohmtools/steps";
import { useApp } from "~/state/app";

/** In px, by which the blocks are laid out: none of them is measured. */
interface Size {
  /** Of a day */
  column: number;
  /** Of an hour */
  hour: number;
  /** The size of text */
  rem: number;
}

/** In px, of a day on A4 upright */
const PAPER = 100;

const remNow = () =>
  parseFloat(getComputedStyle(document.documentElement).fontSize);

/** A finger or a mouse that moved farther meant something else than a press. */
const PRESS = 10;

type Pressed =
  Omit<OpenDetails, "page" | "at"> | Omit<OpenAllDay, "page" | "at">;

/** What the mouse rings has it in common. */
export const ringName = ({ name }: Pick<Lesson, "name">) => composed(name);

export function createGrid() {
  const { plan, open } = useApp();
  const step = createStep();
  const isShortWindow = createMediaQuery(QUERIES.short);
  /** Set before the browser counts the sheets. Nothing depends on the window then: no observer speaks for a sheet. */
  const [isPaper, setIsPaper] = createSignal(false);
  for (const event of ["beforeprint", "afterprint"] as const)
    makeEventListener(window, event, () => {
      setIsPaper(event === "beforeprint");
      flush();
    });
  const isShort = createMemo(() => !isPaper() && isShortWindow());
  const isOneDay = createMemo(() => !isPaper() && step() === "narrow");
  const columns = createMemo<readonly Column[]>(() =>
    isOneDay() ? [plan.column()] : COLUMNS,
  );
  /** A phone's "Sonstige" stands alone. */
  const hasHours = createMemo(() => columns()[0] !== "other");

  const [rem, setRem] = createSignal(remNow());
  const [track, setTrack] = createSignal<{ width: number; height: number }>();
  /** The least height of an hour */
  const leastHour = createMemo(() =>
    hourHeight(plan.grid().shortest, { rem: rem(), isShort: isShort() }),
  );
  /** `undefined` until the browser has laid out the empty grid, before the first picture */
  const size = createMemo<Size | undefined>(() => {
    const measured = track();
    if (!measured) return;
    if (isPaper()) return { column: PAPER, hour: leastHour(), rem: rem() };
    return {
      // Less the line at its left
      column: measured.width / columns().length - 1,
      hour: measured.height / HOUR_COUNT,
      rem: rem(),
    };
  });

  const [hovered, setHovered] = createSignal<Block<Meeting>>();
  /** A block that goes away under a resting mouse sends no "leave": it is looked for in the grid of now. */
  const ringed = createMemo<ReadonlySet<string>>(() => {
    const names =
      hovered()?.meetings.map(({ lesson }) => ringName(lesson)) ?? [];
    const [first] = hovered()?.meetings ?? [];
    const isThere =
      first &&
      plan.grid().columns[first.column].some(({ id }) => id === first.id);
    return new Set(isThere ? names : []);
  });

  /** What the open popup hangs at: the first class of a block, the days of a chip */
  const openKey = createMemo(() => {
    const popup = open.popup();
    if (popup?.kind === "details") return popup.block;
    return popup?.kind === "allDay" ? popup.columns.join() : undefined;
  });
  let down: { x: number; y: number; key: string | undefined } | undefined;

  function press(what: Pressed, event: MouseEvent) {
    const { clientX: x, clientY: y } = event;
    const isKey = event.detail === 0;
    const start = isKey ? undefined : down;
    if (start && Math.hypot(x - start.x, y - start.y) > PRESS) return;
    const key = what.kind === "details" ? what.block : what.columns.join();
    if (key === (start ? start.key : openKey())) return open.hide();
    const page: Page = { view: plan.view(), week: plan.week() };
    const isAtElement = isKey || what.kind === "allDay";
    open.show({ ...what, page, at: isAtElement ? null : { x, y } });
  }

  return {
    isPaper,
    isShort,
    isOneDay,
    columns,
    hasHours,
    size,
    measure(track: { width: number; height: number }) {
      setRem(remNow());
      setTrack(track);
    },
    leastHour,
    /** The names that the mouse is over */
    ringed,
    hover: (block?: Block<Meeting>) => void setHovered(() => block),
    openKey,
    /** Opens it, or closes it where it is what is open */
    press,
    /** What is open as the pointer goes down: that alone may close it. */
    pressBegins: ({ clientX: x, clientY: y }: PointerEvent) => {
      down = { x, y, key: openKey() };
    },
  };
}

export type GridState = ReturnType<typeof createGrid>;

export const GridContext = createContext<GridState>();
export const useGrid = () => useContext(GridContext);
