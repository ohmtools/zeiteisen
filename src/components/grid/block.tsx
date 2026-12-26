import { StickyNote } from "@lucide/solid";
import { createMemo, For, Show } from "solid-js";

import type { Meeting } from "~/lib/grid/grid";
import { type Block, SHORTEST } from "~/lib/grid/lanes";
import { linesIn, placeOf } from "~/lib/grid/places";
import {
  collectedNames,
  collectedText,
  colourOf,
  hiddenText,
  linesUnderOther,
  rhythmInBlock,
} from "~/lib/grid/texts";
import { writtenGroup } from "~/lib/model/groups";
import type { Kind, Lesson } from "~/lib/model/lesson";
import time from "~/lib/texts/time.json";
import { type Some, useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useGrid } from "./grid-context";
import { showsBlock } from "./shown-blocks";

const say = textsOf(time);

const COLOURS: Record<Kind, string> = {
  SU: "bg-kind-su border-kind-su-border",
  Pr: "bg-kind-pr border-kind-pr-border",
  Ue: "bg-kind-ue border-kind-ue-border",
  Tu: "bg-kind-tu border-kind-tu-border",
  S: "bg-kind-s border-kind-s-border",
  WF: "bg-kind-wf border-kind-wf-border",
};

const detailsOf = ({ meetings }: Block<Meeting>) => ({
  kind: "details" as const,
  block: meetings[0].id,
  meetings,
  picked: meetings.length === 1 ? meetings[0] : null,
});

/** One class or several that share a lane, as a button at its hours; under "Sonstige" in the list */
export function BlockButton(props: {
  block: Block<Meeting>;
  /** There a class says which weeks it is in. */
  isInGeneral: boolean;
}) {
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
    any(({ lesson }) => grid.ringed().has(lesson.name)),
  );
  const isOpen = createMemo(() => grid.openKey() === first().id);

  /** How many lines of text it holds */
  const lines = createMemo(() => {
    const { start, end } = props.block;
    const { hour, rem } = grid.size()!;
    return linesIn(Math.max(end - start, SHORTEST), hour, rem);
  });

  return (
    <button
      type="button"
      ref={showsBlock(() => props.block)}
      data-block={first().id}
      aria-haspopup="dialog"
      aria-expanded={isOpen() ? "true" : "false"}
      onClick={(event) => grid.press(detailsOf(props.block), event)}
      style={isOther() ? undefined : placeOf(props.block)}
      class={[
        "flex flex-col items-center overflow-y-clip rounded-sm border px-[3px] py-1 text-center text-xs leading-4 select-none [-webkit-tap-highlight-color:transparent]",
        "transition-[opacity,scale] duration-200 hover:brightness-97 focus-visible:ring-2 focus-visible:ring-ring active:scale-97 dark:hover:brightness-125",
        isOther() ? "relative" : "absolute",
        isCollected()
          ? "border-dashed border-muted-foreground/50 bg-surface"
          : COLOURS[colourOf(first().lesson.kinds)],
        {
          "outline-2 -outline-offset-1 outline-foreground": isOpen(),
          "outline-none": !isOpen(),
          "ring-1 ring-foreground/40": isRinged() && !isLit(),
          "ring-2 ring-foreground": isLit(),
          "z-2": !isLit(),
          "z-3": isLit(),
          "opacity-30": isDimmed(),
        },
      ]}
    >
      <Show when={isMarked()}>
        <StickyNote
          aria-hidden="true"
          class="absolute top-1.5 right-[3px] size-3 text-block-kind"
        />
      </Show>
      <Show
        when={isCollected()}
        fallback={
          <OneClass
            meeting={first()}
            lines={lines()}
            isMarked={isMarked()}
            isInGeneral={props.isInGeneral}
          />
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

/** Room for the mark of the notes, on both sides, so that the name stays in the middle */
const BESIDE_MARK = "mx-3.5";

interface Aside {
  long: string;
  short: string;
  isWarning: boolean;
}

/** That nobody knows its dates, and in "Allgemein" the weeks it is in */
function asideOf({ when: { rhythm } }: Lesson, isInGeneral: boolean) {
  if (rhythm === "SH1" || rhythm === "SH2")
    return {
      long: say("periodUnclear"),
      short: say("periodUnclearShort"),
      isWarning: true,
    };
  const text = isInGeneral && rhythmInBlock(rhythm, say);
  return text ? { ...text, isWarning: false } : null;
}

function OneClass(props: {
  meeting: Meeting;
  lines: number;
  isMarked: boolean;
  isInGeneral: boolean;
}) {
  const { isShort } = useGrid();
  const lesson = () => props.meeting.lesson;
  const isOther = () => props.meeting.column === "other";
  const aside = createMemo(() => asideOf(lesson(), props.isInGeneral));
  const linesOfOther = () => linesUnderOther(props.meeting, say);
  return (
    <>
      <span
        style={{ "-webkit-line-clamp": isOther() ? "none" : props.lines - 1 }}
        class={[
          "line-clamp-1 shrink-0 self-stretch font-semibold text-ellipsis wrap-normal text-foreground",
          props.isMarked && BESIDE_MARK,
        ]}
      >
        {lesson().name}
      </span>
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
              <span class="hidden h-4 flex-wrap justify-center gap-x-1.5 overflow-y-clip [@container(height>=0.97rem)]:flex [@container(height>=1.97rem)]:h-auto [@container(height>=1.97rem)]:flex-col [@container(height>=1.97rem)]:items-center">
                <Room room={props.meeting.room} />
                <AsideText aside={aside()} />
              </span>
            </span>
          }
        >
          <span class="@container flex flex-col items-center self-stretch">
            <AsideText aside={aside()?.isWarning ? aside() : null} />
            <span class="flex flex-wrap justify-center gap-x-1 font-mono whitespace-nowrap text-block-room">
              <For each={linesOfOther()} keyed={false}>
                {(line) => <span>{line()}</span>}
              </For>
            </span>
            <Room room={props.meeting.room} />
            <AsideText aside={aside()?.isWarning ? null : aside()} />
          </span>
        </Show>
      </Show>
      <span class="sr-only">
        {[
          aside()?.long,
          ...(isShort() && isOther() ? linesOfOther() : []),
          hiddenText(props.meeting, say, props.isMarked),
        ]
          .filter(Boolean)
          .join(" ")}
      </span>
    </>
  );
}

/** Never cut: a wider one runs out on both sides alike. */
const Room = (props: { room: string }) => (
  <Show when={props.room}>
    <span class="shrink-0 font-mono whitespace-nowrap text-block-room">
      {props.room}
    </span>
  </Show>
);

const AsideText = (props: { aside: Aside | null }) => (
  <Show when={props.aside}>
    {(aside) => (
      <span
        aria-hidden="true"
        class={[
          "order-first shrink-0 whitespace-nowrap",
          aside().isWarning
            ? "text-warning"
            : "text-muted-foreground [@container(height>=1.97rem)]:order-none",
        ]}
      >
        <span
          class={
            aside().isWarning
              ? "[@container(width<5.5rem)]:hidden"
              : "[@container(width<4.75rem)]:hidden"
          }
        >
          {aside().long}
        </span>
        <span
          class={
            aside().isWarning
              ? "hidden [@container(width<5.5rem)]:inline"
              : "hidden [@container(width<4.75rem)]:inline"
          }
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
  return (
    <>
      <span aria-hidden="true" class="contents">
        <For each={shown().names} keyed={false}>
          {(name, i) => (
            <span
              class={[
                "shrink-0 self-stretch truncate font-semibold text-foreground",
                i === 0 && props.isMarked && BESIDE_MARK,
              ]}
            >
              {name()}
            </span>
          )}
        </For>
        <span class="max-w-full shrink-0 truncate text-block-kind">
          {shown().more ? `+${shown().more}` : kinds().join(", ")}
        </span>
      </span>
      <span class="sr-only">
        {[
          collectedText(props.block, say),
          ...(props.isMarked ? [say("mentionedInNotes")] : []),
        ].join(", ")}
      </span>
    </>
  );
}
