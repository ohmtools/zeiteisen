import { Square, SquareCheck, StickyNote } from "@lucide/solid";
import { createMemo, For, Show } from "solid-js";

import { Button } from "~/components/ui/button";
import type { Meeting } from "~/lib/grid/grid";
import type { Mention } from "~/lib/notes/marks";
import notes from "~/lib/texts/notes.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { closePopup } from "~/components/closing";

const text = textsOf(notes);

/** For the details of a class: the lines that mention it, each leads to its place in the notes */
export function LinesInNotes(props: { meeting: Meeting }) {
  const { open } = useApp();
  const { notes } = useLater();
  const mentions = createMemo(() => notes.mentionsOf(props.meeting));
  const goTo = ({ from }: Mention) =>
    closePopup(open, () => notes.ask({ kind: "show", from }));
  return (
    <Show when={mentions().length > 0}>
      <div class="flex gap-3">
        <StickyNote class="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div class="min-w-0 flex-1">
          <p>{text("detailsNotes")}</p>
          <ul class="-mx-2">
            <For each={mentions()} keyed={false}>
              {(mention) => (
                <li>
                  <button
                    type="button"
                    onClick={() => goTo(mention())}
                    class="flex w-full gap-2 rounded-md px-2 py-1.5 text-left wrap-anywhere outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <Show when={mention().task}>
                      {(task) => (
                        <span
                          role="img"
                          aria-label={text(
                            task() === "done" ? "taskDone" : "taskOpen",
                          )}
                          class="flex h-lh shrink-0 items-center text-muted-foreground"
                        >
                          <Show
                            when={task() === "done"}
                            fallback={<Square class="size-4" />}
                          >
                            <SquareCheck class="size-4" />
                          </Show>
                        </span>
                      )}
                    </Show>
                    <span class="min-w-0 flex-1">
                      <span
                        class={[
                          "block empty:hidden",
                          {
                            "text-muted-foreground line-through":
                              mention().task === "done",
                          },
                        ]}
                      >
                        {mention().text}
                      </span>
                      <span class="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                        <Show when={mention().heading}>
                          <span>{mention().heading}</span>
                        </Show>
                        <span class="underline underline-offset-4">
                          {text("goToNote")}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              )}
            </For>
          </ul>
        </div>
      </div>
    </Show>
  );
}

/** An action of the details; not there where it would do nothing */
export function MentionInNotes(props: { meeting: Meeting }) {
  const { open } = useApp();
  const { notes } = useLater();
  const mention = () => {
    const { meeting } = props;
    closePopup(open, () => notes.mention(meeting));
  };
  return (
    <Show when={notes.canMention(props.meeting)}>
      <Button
        variant="ghost"
        onClick={mention}
        class="w-full justify-start gap-3 px-2"
      >
        <StickyNote class="text-muted-foreground" />
        {text("mentionInNotes")}
      </Button>
    </Show>
  );
}
