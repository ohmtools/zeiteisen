import { createRoot, createSignal } from "solid-js";

import { watchParts } from "~/lib/start/missing-parts";

import { isAtRest } from "./at-rest";

const [missed, setMissed] = createRoot(() =>
  createSignal<{ isAskedFor: boolean }>(),
);

/** The last time that a late part did not come; `isAskedFor`: for the first time since a press */
export { missed };

watchParts({
  onMissed: (isAskedFor) => void setMissed({ isAskedFor }),
  isAtRest,
});
