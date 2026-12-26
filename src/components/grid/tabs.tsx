import type { JSX } from "@solidjs/web";
import { createEffect, For } from "solid-js";

import { pickedByKey } from "~/lib/day-keys";
import { DURATION_IN, EASE, wantsLessMotion } from "~/lib/ohmtools/motion";

/**
 * The design's tabs without the UI SDK, 34 kB less in the first load. They pick what the grid shows, so there
 * is no panel of their own.
 */
export function FirstTabs<Value extends string>(props: {
  /** What they pick, for screen readers */
  name: string;
  values: readonly Value[];
  value: Value;
  onPick: (value: Value) => void;
  children: (value: Value) => JSX.Element;
  class: string;
  tabClass: string;
  /** Of the ground of the picked one, which glides from one to the next */
  markClass: string;
}) {
  let list!: HTMLDivElement;
  let last: HTMLElement | undefined;
  createEffect(
    () => props.value,
    () => {
      const mark = list.querySelector<HTMLElement>(
        "[aria-selected=true] > :first-child",
      )!;
      if (last && !wantsLessMotion()) glide(last, mark);
      last = mark;
    },
  );
  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey)
      return;
    const picked = pickedByKey(props.values, props.value, event.key);
    if (picked === null) return;
    event.preventDefault();
    props.onPick(picked);
    const tabs = list.querySelectorAll<HTMLElement>("[role=tab]");
    tabs[props.values.indexOf(picked)].focus();
  }
  // Classes as text: Solid adds those of a list one by one, which the first picture would wait for.
  return (
    <div
      ref={list}
      role="tablist"
      aria-label={props.name}
      onKeyDown={onKeyDown}
      class={`isolate ${props.class}`}
    >
      <For each={props.values}>
        {(value) => {
          const isPicked = () => props.value === value;
          return (
            <button
              type="button"
              role="tab"
              aria-selected={isPicked() ? "true" : "false"}
              tabindex={isPicked() ? 0 : -1}
              onClick={() => props.onPick(value)}
              class={`relative select-none ${props.tabClass}`}
            >
              <span
                aria-hidden="true"
                class={`absolute inset-0 -z-10 ${isPicked() ? props.markClass : ""}`}
              />
              {props.children(value)}
            </button>
          );
        }}
      </For>
    </div>
  );
}

function glide(from: HTMLElement, to: HTMLElement) {
  const start = from.getBoundingClientRect();
  for (const animation of to.getAnimations()) animation.cancel();
  const end = to.getBoundingClientRect();
  to.animate(
    [{ translate: `${start.x - end.x}px`, width: `${start.width}px` }, {}],
    { duration: DURATION_IN, easing: EASE },
  );
}
