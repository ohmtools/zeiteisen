import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { m } from "@/i18n";
import { toast } from "@/lib/ohmtools/toast";
import { watchForNewVersion } from "@/lib/newVersion";
import { reloadLosesNothing, reloadNewest } from "@/lib/reload";

// The browser looks by itself on a start only, and an app may stay open for days.
const CHECK_EVERY_MS = 60 * 60_000;

// Once another tab lets the new version in, the files of this one are gone; a
// form open here must still find its calendar and its upload check.
function loadLaterParts() {
  if (!navigator.serviceWorker.controller) return;
  void Promise.allSettled([
    import("@/components/LocaleCalendar"),
    import("@/components/ExportDialog"),
    import("@/lib/ics"),
    import("@/lib/upload"),
  ]);
}

export function UpdatePrompt() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [replaced, setReplaced] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
  } = useRegisterSW({
    onRegisteredSW: (_url, registration) => setRegistration(registration),
    onNeedRefresh: loadLaterParts,
    // Another tab let the new version in.
    onNeedReload: () => {
      if (reloadLosesNothing()) location.reload();
      else setReplaced(true);
    },
  });

  // On its own the plugin misses versions on a page no worker controls, and
  // any after the first one it holds to be another tab's.
  useEffect(() => {
    if (!registration) return;
    return watchForNewVersion(registration, () => {
      setNeedRefresh(true);
      loadLaterParts();
    });
  }, [registration, setNeedRefresh]);

  useEffect(() => {
    if (!registration) return;
    let checked = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (Date.now() - checked < CHECK_EVERY_MS) return;
      checked = Date.now();
      registration.update().catch(() => {});
    };
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [registration]);

  useEffect(() => {
    if (!needRefresh && !replaced) return;
    toast(m.app_update_ready(), {
      id: "app-update",
      duration: Infinity,
      // `updateServiceWorker` does nothing on a page no worker controls.
      action: { label: m.app_update_reload(), onClick: () => void reloadNewest() },
      onDismiss: () => {
        setNeedRefresh(false);
        setReplaced(false);
      },
    });
  }, [needRefresh, setNeedRefresh, replaced]);

  return null;
}
