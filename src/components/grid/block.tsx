import type { JSX } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";

import { StickyNote } from "~/components/first/icons";
import type { Meeting } from "~/lib/grid/grid";
import { type Block, lengthOf } from "~/lib/grid/lanes";
import { linesIn, placeOf } from "~/lib/grid/places";
import {
  collectedNames,
  collectedText,
  colourOf,
  hiddenText,
  isUnclear,
  linesUnderOther,
  rhythmInBlock,
} from "~/lib/grid/texts";
import { writtenGroup } from "~/lib/model/groups";
import type { Lesson } from "~/lib/model/lesson";
import time from "~/lib/texts/time.json";
import type { View } from "~/lib/time/opening";
import { type Some, useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { ringName, useGrid } from "./grid-context";
import { KIND_COLOURS } from "./kind-colours";
import { showsBlock } from "./shown-blocks";

const sayTime = textsOf(time);

const detailsOf = ({ meetings }: Block<Meeting>) => ({
  kind: "details" as const,
  block: meetings[0].id,
  meetings,
  picked: meetings.length === 1 ? meetings[0] : null,
});

const BLOCK =
  "flex flex-col items-center overflow-y-clip rounded-sm border px-[3px] py-1 text-center text-xs leading-4 select-none [-webkit-tap-highlight-color:transparent] transition-[opacity,scale] duration-200 hover:brightness-97 focus-visible:ring-2 focus-visible:ring-ring active:scale-97 dark:hover:brightness-125";

/** One class or several that share a lane, as a button at its hours; under "Sonstige" in the list */
export function BlockButton(props: { block: Block<Meeting> }) {
  const app = useApp();
  const grid = useGrid();
  const first = () => props.block.meetings[0];
  const isOther = () => first().column === "other";
  const isCollected = () => props.block.meetings.length > 1;

  const any = (some: Some) => props.block.meetings.some(some);
  const isLit = createMemo(() => any(app.lit()));
  const isMarked = createMemo(() => any(app.marks()));
  const isDimmed = createMemo(() => props.block.meetings.every(app.dimmed()));
  const isRinged = createMemo(() =>
    any(({ lesson }) => grid.ringed().has(ringName(lesson))),
  );
  const isOpen = createMemo(() => grid.openKey() === first().id);

  /** How many lines of text it holds */
  const lines = createMemo(() => {
    const { hour, rem } = grid.size()!;
    return linesIn(lengthOf(props.block), hour, rem);
  });

  const look = () =>
    [
      isOther() ? "relative" : "absolute",
      isCollected()
        ? "border-dashed border-muted-foreground/50 bg-surface"
        : KIND_COLOURS[colourOf(first().lesson.kinds)],
      isOpen()
        ? "outline-2 -outline-offset-1 outline-foreground"
        : "outline-none",
      isLit()
        ? "z-3 ring-2 ring-foreground forced-colors:not-focus-visible:outline-2 forced-colors:not-focus-visible:outline-[Highlight] forced-colors:not-focus-visible:outline-solid"
        : "z-2",
      isRinged() && !isLit()
        ? `ring-1 ring-foreground/40 ${isOpen() ? "" : "forced-colors:not-focus-visible:outline-1 forced-colors:not-focus-visible:outline-[CanvasText] forced-colors:not-focus-visible:outline-solid"}`
        : "",
      isDimmed() ? "opacity-30" : "",
    ].join(" ");

  return (
    <button
      type="button"
      ref={showsBlock(() => props.block)}
      data-block={first().id}
      aria-haspopup="dialog"
      aria-expanded={isOpen() ? "true" : "false"}
      onClick={(event) => grid.press(detailsOf(props.block), event)}
      style={isOther() ? undefined : placeOf(props.block)}
      class={`${BLOCK} ${look()}`}
    >
      <Show
        when={isCollected()}
        fallback={
          <OneClass meeting={first()} lines={lines()} isMarked={isMarked()} />
        }
      >
        <SeveralClasses
          block={props.block}
          lines={lines()}
          isMarked={isMarked()}
        />
      </Show>
    </button>
  );
}

/**
 * With the mark of the notes at its end. There is as much room before the text, so that it stands in the middle;
 * where that is too little, this room goes first, and only then the end of the text.
 */
const Line = (props: {
  isMarked: boolean;
  class?: string;
  children: JSX.Element;
}) => (
  <span class={["flex shrink-0 self-stretch", props.class]}>
    <Show when={props.isMarked}>
      <span class="w-3.5 shrink-999" />
    </Show>
    {props.children}
    <Show when={props.isMarked}>
      <StickyNote
        aria-hidden="true"
        class="mt-0.5 ml-0.5 size-3 shrink-0 text-block-kind"
      />
    </Show>
  </span>
);
/** As wide as its longest word, and wider where there is room */
const IN_LINE = "w-min min-w-0 flex-auto";

interface Aside {
  long: string;
  short: string;
  isWarning: boolean;
}

/** That nobody knows its dates, and in "Allgemein" the weeks it is in */
function asideOf(lesson: Lesson, view: View) {
  if (isUnclear(lesson))
    return {
      long: sayTime("periodUnclear"),
      short: sayTime("periodUnclearShort"),
      isWarning: true,
    };
  const text = view === "general" && rhythmInBlock(lesson.when.rhythm, sayTime);
  return text ? { ...text, isWarning: false } : null;
}

function OneClass(props: {
  meeting: Meeting;
  lines: number;
  isMarked: boolean;
}) {
  const { plan } = useApp();
  const { isShort } = useGrid();
  const lesson = () => props.meeting.lesson;
  const isOther = () => props.meeting.column === "other";
  const aside = createMemo(() => asideOf(lesson(), plan.view()));
  const linesOfOther = () => linesUnderOther(props.meeting, sayTime);
  /** The room keeps its line, the name gives way. */
  const linesOfName = () =>
    Math.max(1, props.lines - (props.meeting.room && !isShort() ? 2 : 1));
  return (
    <>
      <Line isMarked={props.isMarked}>
        <span
          // Without any number a word that is too wide would end without its "…".
          style={{ "-webkit-line-clamp": isOther() ? 99 : linesOfName() }}
          class={`line-clamp-1 font-semibold text-ellipsis wrap-normal text-foreground ${IN_LINE}`}
        >
          {lesson().name}
        </span>
      </Line>
      <span class="flex max-w-full shrink-0 whitespace-pre text-block-kind">
        <span class="truncate">{lesson().kinds.join(", ")}</span>
        <Show when={lesson().group}>
          {(group) => <span class="shrink-0"> · {writtenGroup(group())}</span>}
        </Show>
      </span>
      <Show when={!isShort()}>
        <Show
          when={isOther()}
          fallback={
            // What is left says itself what it holds: a line for each, one for both, or none.
            <span class="min-h-0 flex-1 self-stretch [container-type:size]">
              <span class="hidden h-4 flex-wrap justify-center gap-x-1.5 overflow-y-clip [@container(height>=0.97rem)]:flex [@container(height>=1.97rem)]:h-auto [@container(height>=1.97rem)]:flex-col [@container(height>=1.97rem)]:flex-nowrap [@container(height>=1.97rem)]:items-center">
                <Room room={props.meeting.room} />
                <AsideText
                  aside={aside()}
                  isBesideRoom={!!props.meeting.room}
                />
              </span>
            </span>
          }
        >
          <span class="@container flex flex-col items-center self-stretch">
            <AsideText aside={aside()?.isWarning ? aside() : null} />
            <span class="flex flex-wrap justify-center gap-x-1 font-mono text-block-room">
              <For each={linesOfOther()} keyed={false}>
                {(line) => <span>{line()}</span>}
              </For>
            </span>
            <Room room={props.meeting.room} wraps />
            <AsideText aside={aside()?.isWarning ? null : aside()} />
          </span>
        </Show>
      </Show>
      <span class="sr-only">
        {[
          aside()?.long,
          ...(isShort() && isOther() ? linesOfOther() : []),
          hiddenText(props.meeting, sayTime, props.isMarked),
        ]
          .filter(Boolean)
          .join(" ")}
      </span>
    </>
  );
}

/** Never cut: a wider one runs out on both sides alike, or wraps where there is room below. */
const Room = (props: { room: string; wraps?: boolean }) => (
  <Show when={props.room}>
    <span
      class={[
        "shrink-0 font-mono text-block-room",
        props.wraps ? "max-w-full wrap-anywhere" : "whitespace-nowrap",
      ]}
    >
      {props.room}
    </span>
  </Show>
);

const AsideText = (props: { aside: Aside | null; isBesideRoom?: boolean }) => (
  <Show when={props.aside}>
    {(aside) => (
      <span
        aria-hidden="true"
        class={[
          "shrink-0 whitespace-nowrap",
          // On one line the first stays, and what has no room beside it goes.
          aside().isWarning
            ? "order-first text-[color-mix(in_oklab,var(--warning)_85%,var(--foreground))] dark:text-warning"
            : "text-muted-foreground",
        ]}
      >
        <span
          class={[
            aside().isWarning
              ? "[@container(width<5.5rem)]:hidden"
              : "[@container(width<4.75rem)]:hidden",
            props.isBesideRoom &&
              "[@container(height<1.97rem)_and_(width<8rem)]:hidden",
          ]}
        >
          {aside().long}
        </span>
        <span
          class={[
            aside().isWarning
              ? "hidden [@container(width<5.5rem)]:inline"
              : "hidden [@container(width<4.75rem)]:inline",
            props.isBesideRoom &&
              "[@container(height<1.97rem)_and_(width<8rem)]:inline",
          ]}
        >
          {aside().short}
        </span>
      </span>
    )}
  </Show>
);

function SeveralClasses(props: {
  block: Block<Meeting>;
  lines: number;
  isMarked: boolean;
}) {
  const lessons = () => props.block.meetings.map(({ lesson }) => lesson);
  const shown = createMemo(() =>
    collectedNames(
      lessons().map(({ name }) => name),
      props.lines,
    ),
  );
  const kinds = () => [...new Set(lessons().flatMap(({ kinds }) => kinds))];
  const rest = () => (shown().more ? `+${shown().more}` : kinds().join(", "));
  return (
    <>
      <span aria-hidden="true" class="contents">
        <For each={[...shown().names, rest()]} keyed={false}>
          {(line, i) => (
            <Line isMarked={i === 0 && props.isMarked}>
              <span
                class={[
                  `truncate ${IN_LINE}`,
                  i < shown().names.length
                    ? "font-semibold text-foreground"
                    : "text-block-kind",
                ]}
              >
                {line()}
              </span>
            </Line>
          )}
        </For>
      </span>
      <span class="sr-only">
        {[
          collectedText(props.block, sayTime),
          ...(props.isMarked ? [sayTime("mentionedInNotes")] : []),
        ].join(", ")}
      </span>
    </>
  );
}
