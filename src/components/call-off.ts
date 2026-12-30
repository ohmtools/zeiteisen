import { createEffect } from "solid-js";

import { isEscape } from "~/components/notes/fields";
import { useApp } from "~/state/app";

const isElsewhere = ({ type, target }: Event) =>
  type === "pointerdown" ||
  (target as Element).matches("input, textarea, [contenteditable]");

/** What was asked for and is still on its way can be called off as if it were open, or it would open later over something else. */
export function callOff(
  isAwaited: () => boolean,
  hide: () => void = useApp().open.hide,
  { isLeft = isElsewhere, escape = hide } = {},
) {
  createEffect(isAwaited, (isAwaited) => {
    if (!isAwaited) return;
    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    const leave = (event: Event) => isLeft(event) && hide();
    document.addEventListener("pointerdown", leave, options);
    document.addEventListener("focusin", leave, options);
    document.addEventListener(
      "keydown",
      (event) => {
        if (!isEscape(event)) return;
        event.preventDefault();
        event.stopPropagation();
        escape();
      },
      options,
    );
    return () => listening.abort();
  });
}
