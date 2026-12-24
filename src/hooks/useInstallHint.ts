import { useEffect } from "react";
import { m } from "@/i18n";
import { loadIosHintShown, saveIosHintShown } from "@/lib/primitives/storage";
import { isIosBrowserTab } from "@/lib/platform";
import { toast } from "@/lib/ohmtools/toast";

// Safari deletes script storage after 7 days without a visit unless the app is on
// the home screen.
export function useInstallHint() {
  useEffect(() => {
    const installed = matchMedia("(display-mode: standalone)").matches;
    if (!isIosBrowserTab(navigator, installed) || loadIosHintShown()) return;
    saveIosHintShown();
    toast.warning(m.ios_hint(), { duration: Infinity, closeButton: true });
  }, []);
}
