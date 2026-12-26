import type { JSX } from "@solidjs/web";
import { CalendarDays, Check, ChevronLeft, StickyNote } from "@lucide/solid";
import {
  createMemo,
  createSignal,
  createUniqueId,
  flush,
  For,
  onSettled,
  Show,
  untrack,
} from "solid-js";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { KIND_NAMES } from "~/lib/grid/kinds";
import { writtenGroup } from "~/lib/model/groups";
import type { Lesson, SingleDate } from "~/lib/model/lesson";
import { moduleOf } from "~/lib/modules";
import { namesDayOf } from "~/lib/notes/means";
import {
  byMonth,
  captionOf,
  datesOf,
  linksFor,
  monthText,
  nextOf,
  type Offer,
  offersOf,
  pickOf,
  type Row,
  search,
} from "~/lib/notes/picker";
import { classLinksIn } from "~/lib/notes/read";
import { focusQuietly } from "~/lib/ohmtools/last-used";
import details from "~/lib/texts/details.json";
import notes from "~/lib/texts/notes.json";
import {
  clockText,
  columnText,
  dateWithDay,
  dayOfMonth,
  timesText,
} from "~/lib/time/labels";
import { columnOf } from "~/lib/time/weeks";
import { useApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { say } from "~/state/notes";
import { focusFirst, isEnter } from "./fields";
import type { Writer } from "./writer";

const text = textsOf(notes);
const kindName = textsOf(details);

/** The links to the dates that are picked, `pickOf` */
type Picks = ReadonlySet<string>;

const nameOf = ({ name, kinds, group }: Lesson) =>
  [name, kinds.join(", "), group && writtenGroup(group)]
    .filter(Boolean)
    .join(" ");

const slotOf = ({ day, start }: SingleDate) =>
  `${columnText(columnOf(day), say.time)} ${clockText(start)}`;

/** Finds classes by words and days and picks some of their dates. */
export function ClassPicker(props: { writer: Writer }) {
  const { profiles } = useApp();
  const { notes, catalog } = useLater();
  // What it offers is what was there as it opened.
  const today = untrack(notes.today);
  const offers = untrack(() =>
    offersOf(profiles.open(), notes.dates(), (lesson) => [
      moduleOf(lesson, catalog.degreePrograms())?.name[language()] ?? "",
      ...lesson.kinds.map((kind) => kindName(KIND_NAMES[kind])),
    ]),
  );
  const [query, setQuery] = createSignal("");
  const [picks, setPicks] = createSignal<Picks>(new Set());
  /** The row whose class shows all its dates, and that class */
  const [opened, setOpened] = createSignal<{ row: number; offer: Offer }>();
  const found = createMemo(() => search(offers, query(), today));
  let content!: HTMLDivElement;

  const toggle = (...some: string[]) =>
    setPicks((now) => {
      const next = new Set(now);
      const isTaken = some.every((pick) => now.has(pick));
      for (const pick of some)
        if (isTaken) next.delete(pick);
        else next.add(pick);
      return next;
    });
  const insert = (picks: Picks) => {
    if (picks.size) props.writer.insert(linksFor(offers, picks));
  };
  const insertFirst = () => {
    const [first] = found().rows;
    insert(
      picks().size || !first
        ? picks()
        : new Set([pickOf(first.label, first.date)]),
    );
  };

  const open = (row: number, offer: Offer) => {
    setOpened({ row, offer });
    flush();
    focusQuietly(content.querySelector<HTMLElement>("[data-back]")!);
  };
  const goBack = () => {
    const { row } = opened()!;
    setOpened(undefined);
    flush();
    focusQuietly(content.querySelectorAll<HTMLElement>("[data-dates]")[row]);
  };

  return (
    <div
      ref={(element) => (content = element)}
      class="group/picker flex flex-col gap-3"
    >
      <Show
        when={opened()?.offer}
        fallback={
          <>
            <Search value={query()} onInput={setQuery} onEnter={insertFirst} />
            <p role="status" class="text-xs text-muted-foreground empty:hidden">
              {captionOf(found(), offers, say)}
            </p>
            <ul class="-mx-2 flex flex-col compact:max-h-72 compact:overflow-y-auto">
              <For each={found().rows} keyed={false}>
                {(row, i) => (
                  <ClassRow
                    row={row()}
                    today={today}
                    isPicked={picks().has(pickOf(row().label, row().date))}
                    isForEnter={i === 0 && !picks().size}
                    onPick={() => toggle(pickOf(row().label, row().date))}
                    onOpen={() => open(i, row())}
                  />
                )}
              </For>
            </ul>
          </>
        }
      >
        {(offer) => (
          <ClassDates
            offer={offer()}
            offers={offers}
            today={today}
            picks={picks()}
            onPick={toggle}
            onBack={goBack}
          />
        )}
      </Show>
      <div class="sticky -bottom-4 z-1 -mx-4 -mb-4 flex items-center justify-between gap-3 border-t bg-popover px-4 py-3 narrow:bottom-[calc(-1*max(1rem,env(safe-area-inset-bottom)))] narrow:mb-[calc(-1*max(1rem,env(safe-area-inset-bottom)))] narrow:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <p role="status" class="text-xs text-muted-foreground">
          {picks().size
            ? text("datesPicked", { count: picks().size })
            : text("nothingPicked")}
        </p>
        <Button
          class="narrow:h-11"
          disabled={!picks().size}
          onClick={() => insert(picks())}
        >
          {text("pickerInsert")}
        </Button>
      </div>
    </div>
  );
}

function Search(props: {
  value: string;
  onInput: (value: string) => void;
  onEnter: () => void;
}) {
  let field!: HTMLInputElement;
  onSettled(() => focusFirst(field));
  return (
    <Input
      ref={(input) => (field = input)}
      aria-label={text("search")}
      placeholder={text("searchPlaceholder")}
      value={props.value}
      onValueChange={(value) => props.onInput(value)}
      onKeyDown={(event) => {
        if (!isEnter(event)) return;
        event.preventDefault();
        props.onEnter();
      }}
      enterkeyhint="done"
      autocomplete="off"
      autocapitalize="off"
      spellcheck={false}
      class="narrow:h-11"
    />
  );
}

function ClassRow(props: {
  row: Row;
  today: string;
  isPicked: boolean;
  /** The key inserts it while nothing is picked. */
  isForEnter: boolean;
  onPick: () => void;
  onOpen: () => void;
}) {
  const date = () => props.row.date;
  return (
    <li class="flex items-center gap-1 pr-2">
      <button
        type="button"
        aria-pressed={props.isPicked ? "true" : "false"}
        onClick={props.onPick}
        class={[
          "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset narrow:min-h-13",
          { "group-has-[input:focus]/picker:bg-muted": props.isForEnter },
        ]}
      >
        <span
          aria-hidden="true"
          class={[
            "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
            props.isPicked
              ? "border-primary bg-primary text-primary-foreground"
              : "border-foreground/50",
          ]}
        >
          <Show when={props.isPicked}>
            <Check class="size-3.5" />
          </Show>
        </span>
        <span class="flex min-w-0 flex-1 flex-col">
          <span class="truncate font-medium">
            {nameOf(props.row.held.lesson)}
          </span>
          <span class="truncate font-mono text-xs text-muted-foreground">
            {props.row.isExact
              ? [timesText(date()), date().room].filter(Boolean).join(" · ")
              : slotOf(date())}
          </span>
        </span>
        <span
          class={[
            "shrink-0 rounded-sm bg-accent px-1.5 py-0.5 font-mono text-xs",
            {
              "text-muted-foreground line-through": date().day < props.today,
            },
          ]}
        >
          {dateWithDay(date().day, say.time)}
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        data-dates=""
        aria-label={text("moreDates")}
        title={text("moreDates")}
        onClick={props.onOpen}
        class="text-muted-foreground narrow:size-11"
      >
        <CalendarDays />
      </Button>
    </li>
  );
}

/** All dates of a class by month */
function ClassDates(props: {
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
      <div class="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          data-back=""
          aria-label={text("backToClasses")}
          onClick={props.onBack}
          class="-ml-2 narrow:size-11"
        >
          <ChevronLeft />
        </Button>
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium">{nameOf(lesson())}</p>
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
          class="narrow:h-11"
        >
          {text("pickAll")}
        </Button>
      </div>
      <div class="flex flex-col gap-2 compact:-m-1 compact:max-h-72 compact:overflow-y-auto compact:p-1">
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
        class="flex h-8 w-8 shrink-0 items-center font-mono text-xs text-muted-foreground narrow:h-11"
      >
        {props.name}
      </p>
      <div class="grid flex-1 grid-cols-5 gap-1">{props.children}</div>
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
      `${dateWithDay(props.date.day, say.time)} ${clockText(props.date.start)}`,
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
        "relative flex flex-col items-center justify-center rounded-md font-mono leading-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 narrow:h-11",
        props.isTall ? "h-11" : "h-8",
        props.isPicked
          ? "bg-primary text-primary-foreground"
          : ["hover:bg-muted", { "text-muted-foreground": props.isPast }],
        { "ring-[1.5px] ring-foreground": props.isNext },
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
        <span class="text-[10px]">{clockText(props.date.start)}</span>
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
