import { Check } from "@lucide/solid";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  flush,
  For,
  Match,
  Show,
  Switch,
} from "solid-js";

import { plainText } from "~/lib/notes/marks";
import {
  type Line,
  type Piece,
  type PlainPiece,
  ticked,
} from "~/lib/notes/read";
import notes from "~/lib/texts/notes.json";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { ClassChip } from "./class-chip";

const text = textsOf(notes);

/** So many fill any screen. */
const PORTION = 150;

/**
 * The lines to show, for notes of any length: first a screenful, then the others, with room for what somebody does
 * in between. While they are written they stay as they were.
 */
export function createLines(isWriting: Accessor<boolean>) {
  const { notes } = useLater();
  const all = createMemo<Line[]>((before) =>
    before && isWriting() ? before : notes.lines(),
  );
  /** How many more come next. Each time it is set, they do. */
  const [more, setMore] = createSignal(PORTION, { equals: false });
  const lines = createMemo<Line[]>((before) =>
    all().slice(0, (before?.length ?? 0) + more()),
  );
  createEffect(
    () => lines().length < all().length && lines().length,
    (made) => {
      if (made === false) return;
      const next = setTimeout(() => void setMore(PORTION));
      return () => clearTimeout(next);
    },
  );
  return {
    lines,
    makeAll() {
      setMore(Infinity);
      flush();
      setMore(PORTION);
    },
  };
}

/** A ticked line is the same one: its box keeps the focus, and all other lines stay when one is put in between. */
const keyOf = ({ text, task }: Line) =>
  task ? text.slice(0, task.box) + text.slice(task.box + 1) : text;

/** The lines with their boxes and links; `lit`: the one that somebody was led to */
export const Lines = (props: { lines: Line[]; lit: number | undefined }) => (
  <For each={props.lines} keyed={keyOf}>
    {(line, i) => <LineView line={line()} at={i()} isLit={props.lit === i()} />}
  </For>
);

function LineView(props: { line: Line; at: number; isLit: boolean }) {
  const { notes } = useLater();
  const tick = (box: number) =>
    notes.changeLine(notes.text(), props.at, (text) => ticked(text, box));
  return (
    <div
      role={props.line.isHeading ? "heading" : undefined}
      aria-level={props.line.isHeading ? 3 : undefined}
      class={[
        "min-h-lh rounded-sm transition-colors duration-500",
        {
          "font-semibold": props.line.isHeading,
          "bg-accent forced-colors:outline-2 forced-colors:outline-[Highlight] forced-colors:outline-solid":
            props.isLit,
        },
      ]}
    >
      <Show
        when={props.line.task}
        fallback={<Pieces line={props.line} at={props.at} />}
      >
        {(task) => (
          <div class="flex">
            <span>{task().indent}</span>
            <span class="mr-2 flex h-lh items-center">
              <TaskBox
                isDone={task().isDone}
                onClick={() => tick(task().box)}
                aria-label={text("task", { text: plainText(props.line) })}
              />
            </span>
            <div
              class={[
                "min-w-0 flex-1",
                { "text-muted-foreground line-through": task().isDone },
              ]}
            >
              <Pieces line={props.line} at={props.at} />
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}

/** Looks like `ui/checkbox`, which takes ten times as long to make: notes may hold hundreds. */
const TaskBox = (props: {
  isDone: boolean;
  onClick: () => void;
  "aria-label": string;
}) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={props.isDone ? "true" : "false"}
    aria-label={props["aria-label"]}
    tabindex={-1}
    onClick={props.onClick}
    class="relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-foreground/50 shadow-xs outline-none after:absolute after:-inset-x-3 after:top-1/2 after:h-lh after:-translate-y-1/2 focus-visible:border-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground dark:not-aria-checked:bg-input/30"
  >
    <Show when={props.isDone}>
      <Check class="size-3.5" />
    </Show>
  </button>
);

const ofKind = <Kind extends Piece["kind"]>(piece: Piece, kind: Kind) =>
  piece.kind === kind ? (piece as Extract<Piece, { kind: Kind }>) : undefined;

const Pieces = (props: { line: Line; at: number }) => (
  <For each={props.line.pieces} keyed={false}>
    {(piece, i) => (
      <Switch
        fallback={<span data-piece="">{(piece() as PlainPiece).shows}</span>}
      >
        <Match when={ofKind(piece(), "web")}>
          {(link) => (
            <a
              data-piece=""
              href={link().address}
              target="_blank"
              rel="noopener"
              tabindex={-1}
              class="underline underline-offset-4"
            >
              {link().shows}
            </a>
          )}
        </Match>
        <Match when={ofKind(piece(), "class")}>
          {(link) => (
            <ClassChip piece={link()} at={{ line: props.at, piece: i }} />
          )}
        </Match>
      </Switch>
    )}
  </For>
);
