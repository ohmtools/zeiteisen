import { flush } from "solid-js";

import type { Open } from "~/state/open";

/** Closes the popup; `then` may move the focus, which the popup gives back in a microtask of its own. */
export function closePopup(open: Open, then: () => void) {
  open.hide();
  flush();
  queueMicrotask(then);
}
