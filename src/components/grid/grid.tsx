import { createResizeObserver } from "@solid-primitives/resize-observer";
import {
  createMemo,
  createRenderEffect,
  createSignal,
  For,
  Show,
} from "solid-js";

import { addDays } from "~/lib/days";
import { emptyBecause } from "~/lib/grid/empty";
import {
  HOUR_COUNT,
  HOURS as SPAN,
  overhang,
  shareOf,
} from "~/lib/grid/places";
import type { Column } from "~/lib/model/lesson";
import { type Direction, stepFrom } from "~/lib/swipes";
import { clockText } from "~/lib/time/labels";
import { openingClass } from "~/lib/time/opening";
import { createStep } from "~/lib/ohmtools/steps";
import { useApp } from "~/state/app";
import { DayColumn, HOURS, OtherColumn } from "./column";
import { EmptyCard } from "./empty-card";
import { createGrid, GridContext, useGrid } from "./grid-context";
import { createMotion } from "./motion";
import { Rows, TRACKS } from "./rows";
import { blockAt } from "./shown-blocks";
import { swiped } from "./touches";
// Mostly of what the grid opens, but alone it would be one more file to load.
import "./sheet.css";

/** In minutes, the first and the last included */
const FULL_HOURS = Array.from(
  { length: HOUR_COUNT + 1 },
  (_, i) => SPAN.start + i * 60,
);

export function Grid() {
  const { plan, now, profiles } = useApp();
  const step = createStep();
  const grid = createGrid();
  const { columns, hasHours } = grid;
  const [frame, setFrame] = createSignal<HTMLElement>();
  const [track, setTrack] = createSignal<HTMLElement>();
  let scroller!: HTMLDivElement;

  /** Scrolls only if the class that runs or comes next is out of sight, and leaves now in sight if both fit. */
  function open(track: HTMLElement, height: number) {
    const today = plan.today();
    if (!today || !columns().includes(today)) return;
    const { minutes } = now();
    const first = openingClass(plan.grid().columns[today], minutes);
    if (!first) return;
    const placeOf = (minute: number) => shareOf(minute) * height;
    const inSight =
      scroller.getBoundingClientRect().bottom -
      track.getBoundingClientRect().top;
    const from = [SPAN.start, Math.min(minutes, first.start)].find(
      (minute) => placeOf(first.end) - placeOf(minute) <= inSight,
    );
    scroller.scrollTop = placeOf(from ?? first.start);
  }
  // It speaks for the first time once the empty grid is laid out, before that is painted.
  createResizeObserver(track, ({ width, height }, hours) => {
    if (!grid.size()) open(hours, height);
    grid.measure({ width, height });
  });

  function go(direction: Direction) {
    const view = plan.view();
    const place = { column: plan.column(), week: plan.week() };
    const days = direction === "next" ? 7 : -7;
    if (step() === "narrow") plan.goTo(stepFrom(place, direction, view) ?? {});
    else if (step() === "compact" && view === "week")
      plan.goTo({ week: addDays(place.week, days) });
  }
  /** A phone's "Sonstige" is no part of the hours: from its beginning on, and they stand where they were after it. */
  const list = createMemo(
    () =>
      !hasHours() &&
      plan.view() + plan.week() + plan.filter() + profiles.open().name,
  );
  let kept = 0;
  // Before every other effect: one of them scrolls to the class that a link of the notes means.
  createRenderEffect(list, (list, before) => {
    if (before === undefined) return;
    if (!before) kept = scroller.scrollTop;
    scroller.scrollTop = list ? 0 : kept;
  });
  createMotion(frame, grid);
  const below = createMemo(() =>
    overhang(
      columns()
        .filter((column) => column !== "other")
        .flatMap((column) => plan.grid().columns[column]),
    ),
  );

  const empty = createMemo(() =>
    emptyBecause(profiles.open(), { view: plan.view(), grid: plan.grid() }),
  );

  return (
    <GridContext value={grid}>
      {/* The column of the hours is as wide as they are, also with a smallest size of letters set in the browser:
          `ch` is that of this element, which has their letters. */}
      <div
        class={[
          "flex min-h-0 flex-1 font-mono text-xs py-4 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] compact:py-6 compact:pr-[max(1.5rem,env(safe-area-inset-right))] compact:pl-[max(1.5rem,env(safe-area-inset-left))] short:py-3 compact:[--labels:max(3.5rem,5ch+0.75rem)]",
          hasHours() ? "[--labels:max(3rem,5ch+0.5rem)]" : "[--labels:0rem]",
        ]}
      >
        <div
          ref={[setFrame, swiped(go)]}
          data-grid=""
          tabindex={-1}
          onPointerDown={grid.pressBegins}
          // What a pointer opens leaves the focus where it is, in the notes for one.
          onMouseDown={(event) =>
            blockAt(event.target) && event.preventDefault()
          }
          onPointerOver={({ pointerType, target }) =>
            grid.hover(pointerType === "mouse" ? blockAt(target) : undefined)
          }
          onPointerLeave={() => grid.hover()}
          style={{ "--days": columns().length }}
          class="relative isolate min-w-0 flex-1 touch-pan-y touch-pinch-zoom overflow-clip rounded-r-lg border-y border-r font-sans text-base outline-none [--rows:2rem] compact:[--rows:4.75rem]"
        >
          <div
            ref={scroller}
            class="h-full scroll-pt-(--rows) overflow-x-hidden overflow-y-auto overscroll-none [container-type:size]"
          >
            <Rows />
            <div
              style={{
                "--hours": `max(var(--sheet, 100cqh) - var(--rows) - 1.25rem, ${HOUR_COUNT * grid.leastHour()}px)`,
                "--overhang": below(),
              }}
              class={[
                TRACKS,
                "relative min-h-[calc(var(--hours)*(1+var(--overhang))+1.25rem)]",
              ]}
            >
              <div
                ref={setTrack}
                aria-hidden="true"
                class={[HOURS, "right-0 left-(--labels)"]}
              >
                <Show when={hasHours()}>
                  <For each={FULL_HOURS}>{(hour) => <Hour hour={hour} />}</For>
                </Show>
              </div>
              <div />
              <For each={columns()}>
                {(column: Column) =>
                  column === "other" ? (
                    <OtherColumn isEmptySaid={empty() !== null} />
                  ) : (
                    <DayColumn column={column} />
                  )
                }
              </For>
            </div>
          </div>
          <Show when={empty()}>
            {(reason) => <EmptyCard because={reason()} />}
          </Show>
        </div>
      </div>
    </GridContext>
  );
}

function Hour(props: { hour: number }) {
  const { isShort } = useGrid();
  return (
    <div
      style={{ top: `${shareOf(props.hour) * 100}%` }}
      class="absolute inset-x-0 h-px"
    >
      {/* Beside the hour: Firefox would put its ground behind the text with a contrast theme. */}
      <div class="absolute inset-0 bg-grid" />
      <Show when={!isShort() || (props.hour / 60) % 2 === 0}>
        <span
          class={[
            "absolute right-full mr-2 font-mono text-xs text-hour",
            props.hour === SPAN.end ? "-translate-y-full" : "-translate-y-1/2",
          ]}
        >
          {clockText(props.hour)}
        </span>
      </Show>
    </div>
  );
}
