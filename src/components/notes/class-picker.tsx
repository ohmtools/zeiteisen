import { CalendarDays, Check } from "@lucide/solid";
import {
  createMemo,
  createSignal,
  flush,
  For,
  onSettled,
  Show,
  untrack,
} from "solid-js";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { KIND_NAMES } from "~/lib/grid/kinds";
import { moduleOf } from "~/lib/modules";
import {
  captionOf,
  linksFor,
  type Offer,
  offersOf,
  pickOf,
  type Row,
  search,
} from "~/lib/notes/picker";
import { focusQuietly } from "~/lib/ohmtools/last-used";
import details from "~/lib/texts/details.json";
import notes from "~/lib/texts/notes.json";
import { dateWithDay, timesText } from "~/lib/time/labels";
import { useApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { sayNotes } from "~/state/notes";
import {
  ClassDates,
  ClassName,
  type Picks,
  SCROLLER,
  slotOf,
} from "./class-dates";
import { focusFirst, isEnter } from "./fields";
import type { Writer } from "./writer";

const text = textsOf(notes);
const sayDetails = textsOf(details);

export function ClassPicker(props: { writer: Writer }) {
  const { profiles } = useApp();
  const { notes, catalog } = useLater();
  // What it offers is what was there as it opened.
  const offers = untrack(() =>
    offersOf(profiles.open(), notes.dates(), (lesson) => [
      moduleOf(lesson, catalog.degreePrograms())?.name[language()] ?? "",
      ...lesson.kinds.map((kind) => sayDetails(KIND_NAMES[kind])),
    ]),
  );
  const [query, setQuery] = createSignal("");
  const [picks, setPicks] = createSignal<Picks>(new Set());
  /** The row whose class shows all its dates, and that class */
  const [opened, setOpened] = createSignal<{ row: number; offer: Offer }>();
  const found = createMemo(() => search(offers, query(), notes.today()));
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
      class="group/picker flex min-h-0 shrink flex-col gap-3 short:gap-2"
    >
      <Show
        when={opened()?.offer}
        fallback={
          <>
            <Search value={query()} onInput={setQuery} onEnter={insertFirst} />
            <p role="status" class="text-xs text-muted-foreground empty:hidden">
              {captionOf(found(), offers, sayNotes)}
            </p>
            <ul class={["-mx-2 flex flex-col", SCROLLER]}>
              <For each={found().rows} keyed={false}>
                {(row, i) => (
                  <ClassRow
                    row={row()}
                    today={notes.today()}
                    isPicked={picks().has(pickOf(row().label, row().date))}
                    isForEnter={i === 0 && !picks().size}
                    onPick={() => toggle(pickOf(row().label, row().date))}
                    onOpen={() => open(i, row())}
                  />
                )}
              </For>
            </ul>
            <Show when={offers.length > 0}>
              <p class="text-xs text-muted-foreground">{text("addDateHint")}</p>
            </Show>
          </>
        }
      >
        {(offer) => (
          <ClassDates
            offer={offer()}
            offers={offers}
            today={notes.today()}
            picks={picks()}
            onPick={toggle}
            onBack={goBack}
          />
        )}
      </Show>
      <div class="-mx-4 flex items-center justify-between gap-3 border-t px-4 pt-3 short:pt-2">
        <p role="status" class="text-xs text-muted-foreground">
          {picks().size
            ? text("datesPicked", { count: picks().size })
            : text("nothingPicked")}
        </p>
        <Button
          class="narrow:h-11 pointer-coarse:h-11"
          disabled={!picks().size}
          onClick={() => insert(picks())}
        >
          {text("insert")}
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
      class="narrow:h-11 pointer-coarse:h-11"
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
  const more = () => text("moreDates", { name: props.row.label });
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
        <span class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span class="flex min-w-0 flex-1 basis-24 flex-col">
            <span class="wrap-anywhere">
              <ClassName lesson={props.row.held.lesson} />
            </span>
            <span class="font-mono text-xs wrap-anywhere text-muted-foreground">
              {props.row.isExact
                ? [timesText(date()), date().room].filter(Boolean).join(" · ")
                : slotOf(date())}
            </span>
          </span>
          <span
            class={[
              "rounded-sm bg-accent px-1.5 py-0.5 font-mono text-xs",
              {
                "text-muted-foreground line-through": date().day < props.today,
              },
            ]}
          >
            {dateWithDay(date().day, sayNotes.time)}
          </span>
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        data-dates=""
        aria-label={more()}
        title={more()}
        onClick={props.onOpen}
        class="text-muted-foreground narrow:size-11 pointer-coarse:size-11"
      >
        <CalendarDays />
      </Button>
    </li>
  );
}
