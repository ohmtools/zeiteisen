import { ChevronLeft, StickyNote } from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import { createMemo, createUniqueId, For, Show } from "solid-js";

import { Button } from "~/components/ui/button";
import { writtenGroup } from "~/lib/model/groups";
import type { Lesson, SingleDate } from "~/lib/model/lesson";
import { namesDayOf } from "~/lib/notes/means";
import {
  byMonth,
  datesOf,
  monthText,
  nextOf,
  type Offer,
  pickOf,
} from "~/lib/notes/picker";
import { classLinksIn } from "~/lib/notes/read";
import notes from "~/lib/texts/notes.json";
import {
  clockText,
  columnText,
  dateWithDay,
  dayOfMonth,
} from "~/lib/time/labels";
import { columnOf } from "~/lib/time/weeks";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { sayNotes } from "~/state/notes";

const text = textsOf(notes);

/** The links to the dates that are picked, `pickOf` */
export type Picks = ReadonlySet<string>;

/** Alone scrolls, between the search and the button, and never gets lower than one row. */
export const SCROLLER =
  "min-h-11 overflow-y-auto overscroll-contain compact:max-h-72";

export const ClassName = (props: { lesson: Lesson }) => (
  <>
    <span class="font-semibold">{props.lesson.name}</span>{" "}
    <span class="text-muted-foreground">
      {props.lesson.kinds.join(", ")}
      {props.lesson.group && ` ${writtenGroup(props.lesson.group)}`}
    </span>
  </>
);

export const slotOf = ({ day, start }: SingleDate) =>
  `${columnText(columnOf(day), sayNotes.time)} ${clockText(start)}`;

export function ClassDates(props: {
  offer: Offer;
  offers: Offer[];
  today: string;
  picks: Picks;
  onPick: (...picks: string[]) => void;
  onBack: () => void;
}) {
  const { notes } = useLater();
  const label = () => props.offer.label;
  const lesson = () => props.offer.held.lesson;
  const dates = createMemo(() => datesOf(props.offers, label()));
  const all = createMemo(() => dates().map((date) => pickOf(label(), date)));
  const slots = () => [
    ...new Set(
      props.offers
        .filter((offer) => offer.label === label())
        .map(({ dates: [first] }) => slotOf(first)),
    ),
  ];
  const next = () => {
    const date = nextOf(dates(), props.today);
    return date && date.day >= props.today ? date : undefined;
  };
  /** The days on which it is held more than once: each date says its time there. */
  const busyDays = createMemo(() => {
    const days = dates().map(({ day }) => day);
    return new Set(days.filter((day, i) => days.indexOf(day) !== i));
  });
  const links = createMemo(() => classLinksIn(notes.lines()));

  return (
    <>
      <div class="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          data-back=""
          aria-label={text("backToClasses")}
          onClick={props.onBack}
          class="-ml-2 narrow:size-11 pointer-coarse:size-11"
        >
          <ChevronLeft />
        </Button>
        <div class="min-w-0 flex-1 basis-24">
          <p class="wrap-anywhere">
            <ClassName lesson={lesson()} />
          </p>
          <p class="font-mono text-xs text-muted-foreground">
            {slots().join(", ")} ·{" "}
            {text("countOfDates", { count: dates().length })}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          aria-pressed={
            all().every((pick) => props.picks.has(pick)) ? "true" : "false"
          }
          onClick={() => props.onPick(...all())}
          class="ml-auto narrow:h-11 pointer-coarse:h-11"
        >
          {text("pickAll")}
        </Button>
      </div>
      <div class={["-m-1 flex flex-col gap-2 p-1", SCROLLER]}>
        <For each={byMonth(dates())}>
          {([month, dates]) => (
            <Month name={monthText(month, language())}>
              <For each={dates}>
                {(date) => (
                  <DateButton
                    date={date}
                    isPicked={props.picks.has(pickOf(label(), date))}
                    isPast={date.day < props.today}
                    isNext={date === next()}
                    isInNotes={links().some((link) =>
                      namesDayOf(link, lesson(), date),
                    )}
                    saysTime={busyDays().has(date.day)}
                    isTall={busyDays().size > 0}
                    onPick={() => props.onPick(pickOf(label(), date))}
                  />
                )}
              </For>
            </Month>
          )}
        </For>
      </div>
    </>
  );
}

function Month(props: { name: string; children: JSX.Element }) {
  const id = createUniqueId();
  return (
    <div role="group" aria-labelledby={id} class="flex gap-2">
      <p
        id={id}
        class="flex h-8 w-8 shrink-0 items-center font-mono text-xs text-muted-foreground narrow:h-11 pointer-coarse:h-11"
      >
        {props.name}
      </p>
      <div class="grid flex-1 grid-cols-[repeat(auto-fill,minmax(max(18%,2.5rem),1fr))] gap-1">
        {props.children}
      </div>
    </div>
  );
}

function DateButton(props: {
  date: SingleDate;
  isPicked: boolean;
  isPast: boolean;
  isNext: boolean;
  isInNotes: boolean;
  saysTime: boolean;
  isTall: boolean;
  onPick: () => void;
}) {
  const name = () =>
    [
      `${dateWithDay(props.date.day, sayNotes.time)} ${clockText(props.date.start)}`,
      props.isPast && text("datePast"),
      props.isNext && text("dateNext"),
      props.isInNotes && text("dateInNotes"),
    ]
      .filter(Boolean)
      .join(", ");
  return (
    <button
      type="button"
      aria-label={name()}
      aria-pressed={props.isPicked ? "true" : "false"}
      onClick={props.onPick}
      class={[
        "relative flex flex-col items-center justify-center rounded-md font-mono leading-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 narrow:h-11 pointer-coarse:h-11",
        props.isTall ? "h-11" : "h-8",
        props.isPicked
          ? "bg-primary text-primary-foreground"
          : ["hover:bg-muted", { "text-muted-foreground": props.isPast }],
        {
          "ring-[1.5px] ring-foreground forced-colors:not-focus-visible:outline-[1.5px] forced-colors:not-focus-visible:outline-[CanvasText] forced-colors:not-focus-visible:outline-solid":
            props.isNext,
        },
      ]}
    >
      <span class="relative self-stretch">
        {dayOfMonth(props.date.day)}
        <Show when={props.isPast}>
          <span
            aria-hidden="true"
            class="absolute inset-x-[22%] top-1/2 h-[1.5px] -translate-y-1/2 bg-current"
          />
        </Show>
      </span>
      <Show when={props.saysTime}>
        <span class="text-xs">{clockText(props.date.start)}</span>
      </Show>
      <Show when={props.isInNotes}>
        <StickyNote
          aria-hidden="true"
          class="absolute top-0.5 right-0.5 size-2.5"
        />
      </Show>
    </button>
  );
}
