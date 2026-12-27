import { CircleSlash, Repeat, Unlink } from "@lucide/solid";
import { createMemo, flush, Show } from "solid-js";

import { elementOf } from "~/components/grid/focus";
import { KIND_COLOURS } from "~/components/grid/kind-colours";
import { colourOf } from "~/lib/grid/texts";
import { isDateOf } from "~/lib/notes/marks";
import type { ClassPiece } from "~/lib/notes/read";
import { chipOf, noticeOf } from "~/lib/notes/say";
import { focusQuietly } from "~/lib/ohmtools/last-used";
import notes from "~/lib/texts/notes.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { sayNotes } from "~/state/notes";
import type { Spot } from "./pressed";

const text = textsOf(notes);

const LOOKS = {
  off: "border-dashed border-muted-foreground/50 text-muted-foreground",
  elsewhere: "border-dashed border-muted-foreground/50 text-muted-foreground",
  gone: "border-dashed border-red bg-red/4 text-destructive",
};

export function ClassChip(props: { piece: ClassPiece; at: Spot }) {
  const { open, lit } = useApp();
  const { notes } = useLater();
  const link = () => props.piece.link;
  const lead = createMemo(() => notes.leadOf(link()));
  const chip = createMemo(() =>
    chipOf(link(), lead(), notes.today(), sayNotes),
  );

  const isFound = () => lead().kind === "found";
  const title = () => {
    const now = lead();
    if (now.kind !== "found") return noticeOf(link(), now, sayNotes).title;
    return text(chip().isRepeated ? "showNextDate" : "showClass");
  };
  const look = () => {
    const now = lead();
    if (now.kind !== "found") return LOOKS[now.kind];
    const { kinds } = chip();
    return kinds.length
      ? KIND_COLOURS[colourOf(kinds)]
      : "border-transparent bg-secondary text-secondary-foreground";
  };
  const struck = () => ({ "line-through": chip().isPast });

  return (
    <button
      type="button"
      data-piece=""
      tabindex={-1}
      aria-label={[
        chip().name,
        chip().kinds.join(", "),
        chip().group,
        chip().isRepeated && text("everyDate"),
        chip().dates,
      ]
        .filter(Boolean)
        .join(" ")}
      title={title()}
      onClick={({ currentTarget }) => {
        const now = lead();
        const popup = open.popup();
        if (now.kind === "found") {
          notes.show(link(), now);
          flush();
          // Whoever does not see the light is led there, too.
          const block = elementOf(isDateOf(now)) ?? elementOf(lit());
          if (block) focusQuietly(block);
        } else if (
          popup?.kind === "notesNotice" &&
          popup.anchor === currentTarget
        )
          open.hide();
        else
          open.show({
            kind: "notesNotice",
            text: notes.text(),
            piece: props.piece,
            at: props.at,
            anchor: currentTarget,
          });
      }}
      class={[
        "mt-0.5 inline-flex h-5 max-w-full items-center gap-1 rounded-sm border px-1.5 align-top text-xs leading-none select-none hover:brightness-97 md:mt-px md:h-4.5 dark:hover:brightness-125",
        look(),
      ]}
    >
      <Show when={!isFound()}>
        <Show
          when={lead().kind === "gone"}
          fallback={<CircleSlash class="size-3 shrink-0" />}
        >
          <Unlink class="size-3 shrink-0" />
        </Show>
      </Show>
      <span
        class={[
          "min-w-0 truncate py-px font-semibold",
          // A single date is only shortened once nothing of the name is left.
          { "shrink-9999": !chip().isRepeated },
          struck(),
        ]}
      >
        {chip().name}
      </span>
      <Show when={chip().kinds.length > 0}>
        <span class="shrink-0 text-block-kind">{chip().kinds.join(", ")}</span>
      </Show>
      <Show when={chip().group}>
        <span class="shrink-0 font-mono">{chip().group}</span>
      </Show>
      <Show when={isFound() && chip().isRepeated}>
        <Repeat class="size-3 shrink-0" />
      </Show>
      <Show when={chip().dates}>
        <span class={["min-w-0 truncate font-mono", struck()]}>
          {chip().dates}
        </span>
      </Show>
    </button>
  );
}
