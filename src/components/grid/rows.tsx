import { createMemo, For, Show } from "solid-js";

import { allDayTitle } from "~/lib/grid/texts";
import { type Column, COLUMNS } from "~/lib/model/lesson";
import time from "~/lib/texts/time.json";
import { type AllDay, allDayOf } from "~/lib/time/events";
import { columnText, dayOfMonth } from "~/lib/time/labels";
import { useApp } from "~/state/app";
import { inLanguage, textsOf } from "~/state/language";
import { useGrid } from "./grid-context";

const sayTime = textsOf(time);

/** The hours and the days. The same everywhere, so that what stands above a day stays in line with it */
export const TRACKS =
  "grid grid-cols-[var(--labels)_repeat(var(--days),minmax(0,1fr))]";

/** What stands above the hours and never scrolls */
export function Rows() {
  const { isOneDay } = useGrid();
  return (
    <div class="sticky top-0 z-30 bg-background print:static">
      <Show when={!isOneDay()}>
        <Heads />
      </Show>
      <AllDayRow />
    </div>
  );
}

const Heads = () => (
  <div class={[TRACKS, "h-10 text-sm font-medium text-muted-foreground"]}>
    <div />
    <For each={COLUMNS}>{(column) => <Head column={column} />}</For>
  </div>
);

function Head(props: { column: Column }) {
  const { plan } = useApp();
  const isToday = () => plan.today() === props.column;
  return (
    <div
      class={[
        "@container flex items-center justify-center border-l",
        { "bg-surface": props.column === "other" },
      ]}
    >
      <span
        data-slides={props.column}
        class="flex items-center gap-2 @max-[4rem]:flex-col @max-[4rem]:gap-0 @max-[4rem]:leading-tight"
      >
        <span class={{ "text-foreground": isToday() }}>
          <Show
            when={props.column === "other"}
            fallback={columnText(props.column, sayTime)}
          >
            <span class="@max-[7rem]:hidden">{sayTime("otherDays")}</span>
            <span class="hidden @max-[7rem]:inline">
              {sayTime("otherDaysShort")}
            </span>
          </Show>
        </span>
        <Show when={plan.dayOf(props.column)}>
          {(day) => (
            <span
              aria-current={isToday() ? "date" : undefined}
              class={[
                "font-mono",
                isToday() && "rounded-sm bg-red px-1 text-red-foreground",
              ]}
            >
              {dayOfMonth(day())}
            </span>
          )}
        </Show>
      </span>
    </div>
  );
}

/** Always there, also when it is empty: the hours keep their place. */
function AllDayRow() {
  const { plan } = useApp();
  const { columns, isOneDay } = useGrid();
  const chips = createMemo(() =>
    allDayOf(plan.events()).filter((chip) =>
      chip.columns.some((column) => columns().includes(column)),
    ),
  );
  return (
    <div class={[TRACKS, "h-8 border-b text-xs compact:h-9 compact:border-t"]}>
      <div class="self-center pr-2 text-right text-hour">
        <Show when={!isOneDay()}>{sayTime("allDayShort")}</Show>
      </div>
      <Show
        when={chips().length}
        fallback={
          <p class="col-start-2 -col-end-1 flex items-center justify-center border-l px-2 text-muted-foreground">
            <span data-slides={columns()[0]} class="truncate">
              {sayTime(plan.view() === "week" ? "allDayNone" : "allDayGeneral")}
            </span>
          </p>
        }
      >
        <For each={columns()}>
          {(column, i) => (
            <div
              style={{ "grid-area": `1 / ${i() + 2}` }}
              class={["border-l", { "bg-surface": column === "other" }]}
            />
          )}
        </For>
        <For each={chips()} keyed={(chip) => chip.columns.join()}>
          {(chip) => <Chip chip={chip()} />}
        </For>
      </Show>
    </div>
  );
}

function Chip(props: { chip: AllDay }) {
  const { columns, isOneDay, openKey, press } = useGrid();
  const key = () => props.chip.columns.join();
  const event = () => props.chip.events[0];
  const more = () => props.chip.events.length - 1;
  const area = () => {
    if (isOneDay()) return "1 / 1 / 2 / -1";
    const places = props.chip.columns.map((one) => columns().indexOf(one));
    const from = Math.max(0, places[0]);
    return `1 / ${from + 2} / 2 / ${Math.max(...places) + 3}`;
  };
  return (
    <button
      type="button"
      data-chip={key()}
      data-slides={props.chip.columns[0]}
      aria-haspopup="dialog"
      aria-expanded={openKey() === key() ? "true" : "false"}
      onClick={(event) =>
        press({ kind: "allDay", columns: props.chip.columns }, event)
      }
      style={{ "grid-area": area() }}
      class={[
        "z-1 mr-0.5 ml-[3px] flex h-7 min-w-0 items-center gap-1.5 self-center rounded-sm px-2 outline-none select-none hover:brightness-97 focus-visible:ring-2 focus-visible:ring-ring dark:hover:brightness-125",
        event().noLectures ? "bg-input" : "bg-secondary",
      ]}
    >
      <Show when={isOneDay()}>
        <span aria-hidden="true" class="shrink-0 text-muted-foreground">
          {sayTime("allDayShort")}
        </span>
      </Show>
      <span class="sr-only">{allDayTitle(props.chip.columns, sayTime)}</span>
      <span class="truncate font-semibold">{inLanguage(event().title)}</span>
      <Show when={more()}>
        {(count) => (
          <>
            <span
              aria-hidden="true"
              class="ml-auto shrink-0 rounded-sm bg-background/40 px-1"
            >
              +{count()}
            </span>
            <span class="sr-only">
              {sayTime("allDayMore", { count: count() })}
            </span>
          </>
        )}
      </Show>
    </button>
  );
}
