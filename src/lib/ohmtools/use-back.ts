// ohmtools/design: shadcn/src/lib/ohmtools/use-back.ts (copied by `ohmtools-design add`, do not edit)
import { useEffect, useEffectEvent } from "react";
import { withoutMotion } from "@/lib/ohmtools/motion";
import { openLevel, type Layer } from "@/lib/ohmtools/page-history";

// While `open`, the browser's back does `back` instead of leaving the app
// (`page-history.ts`): what the back arrow of a page of its own does, or a
// popup's Cancel. Without `back` the level has no way back and stays. `layer`:
// the page, a sub view on it, a dialog's page over both, or a popup over any of
// them (over the plain content it does nothing), each a level of its own.
export function useBack(open: boolean, layer: Layer, back: (() => void) | undefined) {
  const onBack = useEffectEvent((seen: boolean) => {
    if (!back) return false;
    if (seen) withoutMotion(back);
    else back();
    return true;
  });
  useEffect(() => (open ? openLevel(layer, (seen) => onBack(seen)) : undefined), [open, layer]);
}
