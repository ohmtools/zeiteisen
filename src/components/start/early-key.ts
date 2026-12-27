import { createEffect, onSettled } from "solid-js";

import type { App } from "~/state/app";

/**
 * The key of the notes, pressed before their code is there, is heard again once it is. The returned function
 * forgets it.
 */
export function keepEarlyKey(app: App) {
  let early: KeyboardEvent | undefined;
  onSettled(() => {
    const keep = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "n" && !app.later()) early = event;
    };
    addEventListener("keydown", keep);
    return () => removeEventListener("keydown", keep);
  });
  createEffect(app.later, (later) => {
    if (!later || !early) return;
    const { target } = early;
    const again = new KeyboardEvent("keydown", early);
    // What it opens cannot be drawn within an effect.
    queueMicrotask(() => target?.dispatchEvent(again));
  });
  return () => void (early = undefined);
}
