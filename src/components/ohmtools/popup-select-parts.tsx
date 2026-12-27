// ohmtools/design: solid/src/components/ohmtools/popup-select-parts.tsx (copied by `ohmtools-design add`, do not edit)
import type { JSX } from "@solidjs/web";
import { createSignal, For } from "solid-js";
import * as SelectPrimitive from "@ui-sdk/solid/select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectList,
} from "~/components/ui/select";
import { lastInput } from "~/lib/ohmtools/last-used";
import type { Opening } from "~/lib/ohmtools/opening";
import { scrollToMiddle } from "./popup-focus";
import { DrawerTitle, LIST, PopupFrame, PopupPlace } from "./popup-frame";
import { createPopup } from "./popup-root";
import type { SelectOption, SelectProps } from "./popup-select";
import type { LateTrigger } from "./popup-trigger";

export function List(
  props: SelectProps &
    LateTrigger & { labelOf: (option: SelectOption) => JSX.Element },
) {
  const [trigger, setTrigger] = createSignal<HTMLElement>();
  const popup = createPopup({
    place: "anchored",
    open: () => props.isOpen(),
    onOpenChange: (open, event) => props.onOpenChange(open, event),
    anchor: trigger,
  });
  let scrolledFor: Opening | undefined;
  /** UI SDK gives the first focus to the picked entry, the first or the last: that one goes to the middle. */
  const scrollOnce = ({ target }: { target: EventTarget | null }) => {
    if (scrolledFor === popup.opening()) return;
    scrolledFor = popup.opening();
    if (target instanceof HTMLElement && target.matches("[role=option]"))
      scrollToMiddle(target);
  };
  return (
    <Select
      {...popup.root}
      modal={popup.narrow() || "pointer"}
      value={props.value ?? null}
      onValueChange={(value) => value !== null && props.onValueChange(value)}
      disabled={props.disabled}
    >
      <SelectPrimitive.SelectTrigger
        ref={setTrigger}
        id={props.id}
        render={props.renderTrigger}
      />
      <PopupPlace popup={popup}>
        <SelectContent
          {...popup.content}
          align="start"
          sideOffset={4}
          // A finger needs no entry to go on from, and it would look picked.
          initialFocus={
            props.value === undefined && lastInput() === "touch"
              ? "content"
              : undefined
          }
          onFocusIn={scrollOnce}
          class="compact:min-w-[max(9rem,var(--anchor-width))]"
        >
          <PopupFrame popup={popup} list class={LIST}>
            <DrawerTitle>{props.title}</DrawerTitle>
            <SelectList
              aria-label={props.title}
              class="flex flex-col narrow:-mx-2"
            >
              <For each={props.options} keyed={(option) => option.value}>
                {(option) => (
                  <SelectItem value={option().value}>
                    {props.labelOf(option())}
                  </SelectItem>
                )}
              </For>
            </SelectList>
          </PopupFrame>
        </SelectContent>
      </PopupPlace>
    </Select>
  );
}
