import { createEffect, onSettled } from "solid-js";

import type { App } from "~/state/app";

/**
 * The key of the notes, pressed before their code is there, is heard again once it is, unless something else was
 * pressed since. The returned function forgets it.
 */
export function keepEarlyKey(app: App) {
  let early: KeyboardEvent | undefined;
  const forget = () => void (early = undefined);
  onSettled(() => {
    const keep = (event: KeyboardEvent) => {
      const isKey = event.key.toLowerCase() === "n" && !app.later();
      early = isKey ? event : undefined;
    };
    addEventListener("keydown", keep);
    addEventListener("pointerdown", forget);
    return () => {
      removeEventListener("keydown", keep);
      removeEventListener("pointerdown", forget);
    };
  });
  createEffect(app.later, (later) => {
    if (!later || !early) return;
    const { target } = early;
    const again = new KeyboardEvent("keydown", early);
    // What it opens cannot be drawn within an effect.
    queueMicrotask(() => target?.dispatchEvent(again));
  });
  return forget;
}
