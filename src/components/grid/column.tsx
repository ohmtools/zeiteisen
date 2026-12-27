import { createMemo, For, Show } from "solid-js";

import type { Meeting } from "~/lib/grid/grid";
import { type Block, blocksOf } from "~/lib/grid/lanes";
import { nowLine } from "~/lib/grid/places";
import type { Column } from "~/lib/model/lesson";
import grid from "~/lib/texts/grid.json";
import time from "~/lib/texts/time.json";
import { columnText } from "~/lib/time/labels";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { BlockButton } from "./block";
import { useGrid } from "./grid-context";

const sayTime = textsOf(time);
const text = textsOf(grid);

/** Where the hours stand in what scrolls */
export const HOURS = "absolute top-3 h-(--hours)";

/** Its ground and its lines stay as another week comes in: only what has `data-slides` moves. */
export function DayColumn(props: { column: Column }) {
  const { plan } = useApp();
  const { size } = useGrid();
  const blocks = createMemo(() => {
    const now = size();
    return now
      ? blocksOf(plan.grid().columns[props.column], now.column, now.rem)
      : [];
  });
  return (
    <div class="relative border-l">
      <Show when={plan.free().includes(props.column)}>
        <NoLectures column={props.column} />
      </Show>
      <div data-slides={props.column} class={[HOURS, "inset-x-0"]}>
        <Blocks blocks={blocks()} />
      </div>
      <Show when={plan.today() === props.column}>
        <NowLine />
      </Show>
    </div>
  );
}

/** What has no place in the hours: a list from the top on, which never stretches them */
export function OtherColumn(props: {
  /** Something else says already that there is nothing. */
  isEmptySaid: boolean;
}) {
  const { plan } = useApp();
  const { size, isOneDay } = useGrid();
  const meetings = () => plan.grid().columns.other;
  const blocks = createMemo(() =>
    size()
      ? meetings().map((meeting): Block<Meeting> => {
          const { start, end } = meeting;
          return { meetings: [meeting], start, end, lane: 0, lanes: 1 };
        })
      : [],
  );
  const isFree = () => plan.free().includes("other");
  const isSilent = () => meetings().length > 0 || props.isEmptySaid;
  return (
    <div class="relative border-l bg-surface">
      <Show when={isFree() && !isSilent()}>
        <NoLectures column="other" />
      </Show>
      <Show when={isOneDay() && !isFree() && !isSilent()}>
        <p class="absolute inset-x-4 top-9 text-center text-xs text-muted-foreground">
          {text("otherDaysEmpty")}
        </p>
      </Show>
      <div
        data-slides="other"
        class="relative flex flex-col gap-0.5 px-0.5 pt-0.5 pb-2"
      >
        <Blocks blocks={blocks()} />
      </div>
    </div>
  );
}

const Blocks = (props: { blocks: Block<Meeting>[] }) => (
  <For each={props.blocks} keyed={({ meetings: [first] }) => first.id}>
    {(block) => <BlockButton block={block()} />}
  </For>
);

const NoLectures = (props: { column: Column }) => (
  <div class="absolute inset-0 z-1 bg-surface pt-9 text-center text-xs text-muted-foreground">
    <span data-slides={props.column} class="inline-block">
      <span class="sr-only">{columnText(props.column, sayTime)}: </span>
      {sayTime("noLectures")}
    </span>
  </div>
);

function NowLine() {
  const { now } = useApp();
  const share = createMemo(() => nowLine(now().minutes));
  return (
    <Show when={share() !== null}>
      <div
        aria-hidden="true"
        class={[HOURS, "pointer-events-none inset-x-0 z-10 print:hidden"]}
      >
        <div
          style={{ top: `${share()! * 100}%` }}
          class="absolute inset-x-0 h-0.5 -translate-y-1/2 bg-destructive transition-[top] duration-1000 ease-linear"
        >
          <span class="absolute top-1/2 left-0 size-2 -translate-1/2 rounded-full bg-destructive" />
          <span class="absolute top-1/2 left-0 size-2 -translate-1/2 animate-ping rounded-full bg-destructive [animation-duration:2.4s] motion-reduce:hidden" />
        </div>
      </div>
    </Show>
  );
}
