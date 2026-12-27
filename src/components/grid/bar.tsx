import { createEffect, createMemo, Show } from "solid-js";

import { FirstButton, FirstIconButton } from "~/components/first/buttons";
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
} from "~/components/first/icons";
import { ViewControls } from "~/components/ohmtools/view-controls";
import { addDays, type Day } from "~/lib/days";
import type { Filter } from "~/lib/grid/grid";
import { type Column, COLUMNS } from "~/lib/model/lesson";
import { slideIn, wantsLessMotion } from "~/lib/ohmtools/motion";
import { createStep } from "~/lib/ohmtools/steps";
import grid from "~/lib/texts/grid.json";
import time from "~/lib/texts/time.json";
import {
  columnText,
  dayOfMonth,
  relativeWeek,
  weekNumber,
  weekRange,
} from "~/lib/time/labels";
import type { View } from "~/lib/time/opening";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { FirstTabs } from "./tabs";

const text = textsOf(grid);
const sayTime = textsOf(time);

export function Bar() {
  const { plan } = useApp();
  const step = createStep();
  const isWeek = () => plan.view() === "week";
  let ofView: HTMLDivElement | undefined;
  // What belongs to the picked view comes back into sight, unless that would hide the tab with the keyboard's focus.
  createEffect(plan.view, (_, before) => {
    if (before && !document.activeElement?.matches(":focus-visible"))
      ofView?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: wantsLessMotion() ? "instant" : "smooth",
      });
  });
  return (
    <ViewControls>
      <Views />
      {/* Both take the room of the wider one, so that nothing moves between the views. On the smallest phones
          the bar scrolls: there they come first, and what is cut off are the tabs. */}
      <div
        ref={ofView}
        class="grid *:[grid-area:1/1] short:max-[44rem]:order-first"
      >
        <div class={{ invisible: !isWeek() }}>
          <Week />
        </div>
        <div class={{ invisible: isWeek() }}>
          <WeekFilter />
        </div>
      </div>
      <Show when={step() === "narrow"}>
        <Days />
      </Show>
    </ViewControls>
  );
}

// The design's look of tabs
const LIST =
  "rounded-lg bg-muted p-[3px] text-muted-foreground narrow:grid narrow:w-full narrow:auto-cols-[minmax(0,auto)] narrow:grid-flow-col compact:inline-flex compact:h-9 compact:items-center";
const TAB =
  "inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center rounded-md px-[calc(0.5rem+1px)] narrow:px-0.5 short:max-[48rem]:px-1 text-sm font-medium whitespace-nowrap text-foreground/60 narrow:min-w-0 transition-[color,box-shadow] outline-none hover:text-foreground focus-visible:inset-ring focus-visible:inset-ring-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-selected:text-foreground dark:text-muted-foreground dark:hover:text-foreground dark:aria-selected:text-foreground";
const MARK =
  "rounded-md border border-transparent bg-background shadow-sm dark:border-input dark:bg-input/30";

const VIEWS = { week: "viewWeek", general: "viewGeneral" } as const;

function Views() {
  const { plan } = useApp();
  return (
    <FirstTabs<View>
      name={text("views")}
      values={["week", "general"]}
      value={plan.view()}
      onPick={(view) => plan.goTo({ view })}
      class={`${LIST} narrow:h-10`}
      tabClass={TAB}
      markClass={MARK}
    >
      {(view) => <span class="truncate">{text(VIEWS[view])}</span>}
    </FirstTabs>
  );
}

const FILTERS = {
  all: ["allWeeks", "allWeeksShort"],
  even: ["evenWeeks", "evenWeeksShort"],
  odd: ["oddWeeks", "oddWeeksShort"],
} as const;

function WeekFilter() {
  const { plan } = useApp();
  return (
    <FirstTabs<Filter>
      name={text("weekFilter")}
      values={["all", "even", "odd"]}
      value={plan.filter()}
      onPick={plan.setFilter}
      class={`${LIST} narrow:h-9`}
      tabClass={TAB}
      markClass={MARK}
    >
      {(filter) => (
        <>
          <span class="truncate short:hidden [@media(width<22.5rem)]:hidden">
            {text(FILTERS[filter][0])}
          </span>
          <span class="hidden truncate short:inline [@media(width<22.5rem)]:inline">
            {text(FILTERS[filter][1])}
          </span>
        </>
      )}
    </FirstTabs>
  );
}

function Days() {
  const { plan } = useApp();
  return (
    <FirstTabs<Column>
      name={text("pickDay")}
      values={COLUMNS}
      value={plan.column()}
      onPick={(column) => plan.goTo({ column })}
      // "Sonst." is the widest and never cut, however large the text.
      class="grid h-14 grid-cols-[repeat(5,minmax(0,1fr))_minmax(max-content,1fr)] gap-1 max-[13rem]:gap-0"
      tabClass="flex min-w-0 flex-col items-center justify-center rounded-md text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-selected:font-semibold aria-selected:text-red-foreground"
      markClass="rounded-md bg-red"
    >
      {(column) => (
        <>
          <DayName
            name={
              column === "other"
                ? sayTime("otherDaysShort")
                : columnText(column, sayTime)
            }
            isDay={column !== "other"}
          />
          <Show when={plan.dayOf(column)}>
            {(day) => (
              <span class="font-mono text-base max-[13rem]:text-sm text-foreground in-aria-selected:text-red-foreground">
                {dayOfMonth(day())}
              </span>
            )}
          </Show>
        </>
      )}
    </FirstTabs>
  );
}

/** Two letters where large text leaves no room for the English three */
const DayName = (props: { name: string; isDay: boolean }) => (
  <Show
    when={props.isDay && props.name.length > 2}
    fallback={<span>{props.name}</span>}
  >
    <span class="max-[15rem]:sr-only">{props.name}</span>
    <span aria-hidden="true" class="hidden max-[15rem]:inline">
      {props.name.slice(0, 2)}
    </span>
  </Show>
);

function Week() {
  const { plan, now } = useApp();
  const step = createStep();
  const goBy = (days: number) =>
    plan.goTo({ week: addDays(plan.week(), days) });
  return (
    <div class="flex items-center compact:gap-1">
      <FirstIconButton name={text("weekBefore")} onClick={() => goBy(-7)}>
        <ChevronLeft />
      </FirstIconButton>
      <WeekButton />
      <FirstIconButton
        name={text("jumpToToday")}
        // There the calendar has it.
        class="short:max-[44rem]:hidden"
        disabled={!plan.isMoved(step() === "narrow")}
        onClick={plan.goToToday}
      >
        <CalendarCheck />
      </FirstIconButton>
      <FirstIconButton name={text("weekAfter")} onClick={() => goBy(7)}>
        <ChevronRight />
      </FirstIconButton>
      <span class="sr-only" role="status">
        {relativeWeek(plan.week(), now().day, sayTime)}{" "}
        {weekNumber(plan.week(), sayTime)} · {weekRange(plan.week(), sayTime)}
      </span>
      {/* A jump to today within the week changes only the day. */}
      <span class="sr-only" role="status">
        {step() === "narrow" && !plan.isMoved(true)
          ? columnText(plan.column(), sayTime)
          : ""}
      </span>
    </div>
  );
}

/** Opens the calendar that `Later.tsx` shows at it. */
function WeekButton() {
  const { plan, now, open } = useApp();
  const isOpen = () => open.popup()?.kind === "calendar";
  const [week, today] = [plan.week, createMemo(() => now().day)];
  let label!: HTMLSpanElement;
  createEffect(week, (week, before) => {
    if (before) slideIn(label, week > before ? 1 : -1, { distance: 12 });
  });
  return (
    <FirstButton
      class="narrow:min-w-0 narrow:flex-1! narrow:px-0! short:max-[48rem]:px-1!"
      aria-haspopup="dialog"
      aria-expanded={isOpen() ? "true" : "false"}
      onClick={({ currentTarget }) =>
        isOpen()
          ? open.hide()
          : open.show({ kind: "calendar", anchor: currentTarget })
      }
    >
      <span class="grid min-w-0 justify-items-center *:[grid-area:1/1]">
        <span ref={label} class="min-w-0">
          <WeekLabel week={week()} today={today()} />
        </span>
        <span class="invisible h-0 narrow:hidden">
          <WeekLabel {...WIDEST} />
        </span>
      </span>
    </FirstButton>
  );
}

/** "Vor 100 Wochen KW 42 · 12.10.–18.10.": the header is as wide in every week, and the hours keep their place. */
const WIDEST = { week: "2026-10-12", today: "2028-09-11" };

/** Its range of dates shows whole or not at all: half of it would read as another one. */
const WeekLabel = (props: { week: Day; today: Day }) => (
  <span class="flex h-5 flex-wrap items-center justify-center gap-x-1 overflow-hidden compact:gap-x-1.5 whitespace-nowrap">
    <span class="hidden tabular-nums narrow:inline wide:inline">
      {relativeWeek(props.week, props.today, sayTime)}
    </span>
    <span class="font-mono text-xs narrow:font-normal narrow:text-muted-foreground wide:font-normal wide:text-muted-foreground">
      {weekNumber(props.week, sayTime)}
    </span>
    <span class="hidden gap-1 compact:gap-1.5 text-xs font-normal text-muted-foreground narrow:flex [@media(width>=48rem)_and_(height>=600px)]:flex [@media(width>=56rem)]:flex">
      · <span class="font-mono">{weekRange(props.week, sayTime)}</span>
    </span>
  </span>
);
