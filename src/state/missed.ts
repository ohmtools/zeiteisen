import { createRoot, createSignal } from "solid-js";

import { untilLoaded } from "~/lib/ohmtools/late";
import { watchParts } from "~/lib/start/missing-parts";
import start from "~/lib/texts/start.json";

import { isAtRest } from "./at-rest";
import { textsOf } from "./language";
import { hasUnstored } from "./stored";

const text = textsOf(start);

type Miss = Parameters<Parameters<typeof watchParts>[0]["onMissed"]>[0];
const [missed, setMissed] = createRoot(() => createSignal<Miss>());

/** The last time that a late part did not come */
export { missed };

/** What was opened closes only then: another part may be the one missed, while this one is still on its way. */
export const GRACE = 500;
/** A server may also hold back what was asked for, without a word: then it counts as missed, too. */
export const PATIENCE = 15_000;

// What shows them is late, too: until it is there, no toast could be seen.
let toasts: Promise<typeof import("~/lib/ohmtools/toasts")> | undefined;

/** Once at a time, however often it is said, and not before what was opened has closed: a press asks again then. */
export const sayMissed = (after = GRACE) =>
  void setTimeout(async () => {
    toasts ??= untilLoaded(() => import("~/lib/ohmtools/toasts"));
    const { toast } = await toasts;
    const data = hasUnstored() ? "dataUnstored" : "dataSafe";
    toast.error(`${text("partNotLoaded")} ${text(data)}`, { id: "missed" });
  }, after);

watchParts({
  onMissed: (miss) => void setMissed(miss),
  isAtRest,
  reload: () => void loadAnew(),
});
