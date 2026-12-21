import { useEffect } from "react";
import { m } from "@/i18n";
import { loadIosHintShown, saveIosHintShown } from "@/lib/primitives/storage";
import { toast } from "@/lib/ohmtools/toast";

export function useInstallHint() {
  useEffect(() => {
    if (!isIosBrowserTab() || loadIosHintShown()) return;
    saveIosHintShown();
    toast.warning(m.ios_hint(), { duration: Infinity, closeButton: true });
  }, []);
}

function isIosBrowserTab(): boolean {
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as { standalone?: boolean }).standalone === true ||
    matchMedia("(display-mode: standalone)").matches;
  return ios && !standalone;
}
