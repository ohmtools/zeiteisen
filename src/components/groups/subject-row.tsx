import { ChevronRight } from "@lucide/solid";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/solid/collapsible";
import { createMemo, createSignal, flush, For, Show } from "solid-js";

import { Button } from "~/components/ui/button";
import { groupKey } from "~/lib/groups/keys";
import {
  isUsed,
  kindsOf,
  problemOf,
  type Subject,
} from "~/lib/groups/subjects";
import type { Cell } from "~/lib/groups/tree";
import { writtenGroup } from "~/lib/model/groups";
import type { Entry } from "~/lib/model/profile";
import groups from "~/lib/texts/groups.json";
import { textsOf } from "~/state/language";

import { ClassesOfGroup } from "./classes-of-group";
import { Hint } from "./hint";
import { spots } from "./spots";

const text = textsOf(groups);

export interface OfSubject {
  timetable: string;
  entries: Entry[];
  subject: Subject;
}

/** A subject with the groups that are on; opened, with its classes */
export function SubjectRow(props: OfSubject) {
  const used = createMemo(() => props.subject.cells.filter(isUsed));
  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger
          data-spot={spots.subject(props.subject.key)}
          class="group flex min-h-9 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ChevronRight class="size-4 shrink-0 text-muted-foreground transition-transform duration-(--duration-out) ease-move group-aria-expanded:rotate-90" />
          <span class="min-w-0 flex-1 wrap-anywhere">
            <span class="font-semibold">{props.subject.name}</span>{" "}
            <span class="text-muted-foreground">{kindsOf(props.subject)}</span>
          </span>
          <span class="flex max-w-1/2 shrink-0 flex-wrap justify-end gap-1">
            <For each={used()} keyed={groupKey}>
              {(cell) => (
                <Show when={cell().group}>
                  {(group) => (
                    <>
                      {" "}
                      <span
                        class={[
                          "rounded-sm border px-1.5 font-mono text-xs leading-5",
                          used().length === 1
                            ? "border-transparent bg-secondary"
                            : "border-warning text-warning",
                        ]}
                      >
                        {writtenGroup(group())}
                      </span>
                    </>
                  )}
                </Show>
              )}
            </For>
          </span>
        </CollapsibleTrigger>
        <CollapsiblePanel class="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-(--duration-in) ease-move data-ending-style:h-0 data-ending-style:duration-(--duration-out) data-starting-style:h-0">
          <Classes {...props} used={used()} />
        </CollapsiblePanel>
      </Collapsible>
    </li>
  );
}

function Classes(props: OfSubject & { used: Cell[] }) {
  let others: HTMLButtonElement | undefined;
  const [isShowingAll, setShowingAll] = createSignal(false);
  const hint = () => {
    const problem = problemOf(props.subject);
    return problem && text(problem);
  };
  /** How many groups stand behind the button: those without a class on, unless none has one */
  const hidden = () =>
    props.used.length > 0 ? props.subject.cells.length - props.used.length : 0;
  const shown = createMemo(() =>
    hidden() > 0 && !isShowingAll() ? props.used : props.subject.cells,
  );
  /** The line goes with the last class of its group. */
  const keepFocus = (line: HTMLElement) => {
    flush();
    if (!line.isConnected) others?.focus({ preventScroll: true });
  };
  return (
    <div class="ml-4 flex flex-col gap-3 border-l py-2 pr-1 pl-4">
      <Show when={hint()}>{(hint) => <Hint>{hint()}</Hint>}</Show>
      <For each={shown()} keyed={groupKey}>
        {(cell) => (
          <ClassesOfGroup {...props} cell={cell()} onSwitched={keepFocus} />
        )}
      </For>
      <Show when={hidden() > 0}>
        <Button
          ref={(button) => void (others = button)}
          variant="ghost"
          size="sm"
          class="-ml-2.5 self-start text-muted-foreground"
          aria-expanded={isShowingAll() ? "true" : "false"}
          onClick={() => setShowingAll((now) => !now)}
        >
          {isShowingAll()
            ? text("hideOtherGroups")
            : text("showOtherGroups", { count: hidden() })}
        </Button>
      </Show>
    </div>
  );
}
