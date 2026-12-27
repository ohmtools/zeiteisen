import { createUniqueId, For } from "solid-js";

import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import type { SlotFields as Slot, Times } from "~/lib/lesson/form";
import { endAfter, writtenTimes } from "~/lib/lesson/suggestions";
import classes from "~/lib/texts/classes.json";
import { textsOf } from "~/state/language";
import { Labelled, Problem } from "./labelled";
import type { Form } from "./lesson-form";
import type { Offers } from "./offers";
import { PartedInput } from "~/components/parted-input";
import { SuggestInput } from "./suggest-input";

const text = textsOf(classes);

export function SlotFields(props: {
  form: Form;
  offers: Offers;
  /** As its problems are called */
  name: "weekly" | `${number}`;
  slot: Slot;
  onChange: (change: Partial<Slot>) => void;
}) {
  const problemId = createUniqueId();
  const times = (): Times => ({ start: props.slot.start, end: props.slot.end });
  const problem = () => props.form.problem(`${props.name}.times`);
  /** What both held as the start got the focus: an end that was typed then stays. */
  let before: Times | undefined;
  return (
    <>
      <div class="flex flex-col gap-1">
        <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-4">
          <Labelled label={text("start")} isInvalid={problem() !== undefined}>
            <PartedInput
              type="time"
              value={props.slot.start}
              aria-describedby={problemId}
              onFocus={() => (before = times())}
              onBlur={() => (before = undefined)}
              onValueChange={(start) => {
                const end = endAfter(
                  start,
                  before ?? times(),
                  props.offers.times(),
                );
                props.onChange(end === undefined ? { start } : { start, end });
              }}
            />
          </Labelled>
          <Labelled label={text("end")} isInvalid={problem() !== undefined}>
            <PartedInput
              type="time"
              value={props.slot.end}
              aria-describedby={problemId}
              onValueChange={(end) => props.onChange({ end })}
            />
          </Labelled>
        </div>
        <Problem id={problemId}>{problem()}</Problem>
        <ToggleGroup
          aria-label={text("usualTimes")}
          value={[writtenTimes(times())]}
          onValueChange={(pressed, details) => {
            const now = writtenTimes(times());
            const one = props.offers
              .times()
              .find(
                (one) =>
                  writtenTimes(one) !== now &&
                  pressed.includes(writtenTimes(one)),
              );
            if (one) props.onChange(one);
            // A press on the one that is set takes nothing back.
            else details.cancel();
          }}
          class="mt-1 gap-1"
        >
          <For each={props.offers.times()} keyed={writtenTimes}>
            {(one) => (
              <ToggleGroupItem
                value={writtenTimes(one())}
                class="min-h-6 border-transparent px-2 py-0.5 text-xs tabular-nums shadow-none"
              >
                {writtenTimes(one())}
              </ToggleGroupItem>
            )}
          </For>
        </ToggleGroup>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <Labelled
          label={text("room")}
          problem={props.form.problem(`${props.name}.room`)}
        >
          <SuggestInput
            value={props.slot.room}
            onValueChange={(room) => props.onChange({ room })}
            suggestions={props.offers.rooms()}
          />
        </Labelled>
        <Labelled
          label={text("lecturer")}
          problem={props.form.problem(`${props.name}.lecturer`)}
        >
          <SuggestInput
            value={props.slot.lecturer}
            onValueChange={(lecturer) => props.onChange({ lecturer })}
            suggestions={props.offers.lecturers()}
          />
        </Labelled>
      </div>
    </>
  );
}
