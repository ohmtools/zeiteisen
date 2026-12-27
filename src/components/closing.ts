import { createMemo, flush } from "solid-js";

import type { Open } from "~/state/open";

/** Closes the popup; `then` may move the focus, which the popup gives back in a microtask of its own. */
export function closePopup(open: Open, then: () => void) {
  open.hide();
  flush();
  queueMicrotask(then);
}

/** What a popup computes, and once it is closed what it showed last: by then its own work may have changed the answer. */
export const whileOpen = <T extends object>(
  popup: { isOpen: boolean },
  compute: () => T,
) => createMemo<T>((last) => (last && !popup.isOpen ? last : compute()));
