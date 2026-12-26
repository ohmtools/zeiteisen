import { createRoot, createSignal, untrack } from "solid-js";

import { toast } from "~/lib/ohmtools/toasts";
import { watchParts } from "~/lib/start/missing-parts";
import start from "~/lib/texts/start.json";

import { isAtRest } from "./at-rest";
import { textsOf } from "./language";

const text = textsOf(start);

type Miss = Parameters<Parameters<typeof watchParts>[0]["onMissed"]>[0];
const [missed, setMissed] = createRoot(() => createSignal<Miss>());

/** The last time that a late part did not come */
export { missed };

/** Once at a time, however often it is said */
export const sayMissed = () =>
  void toast.error(
    untrack(() => text("partNotLoaded")),
    { id: "missed" },
  );

watchParts({
  onMissed: (miss) => void setMissed(miss),
  isAtRest,
});
