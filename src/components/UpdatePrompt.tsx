import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { m } from "@/i18n";
import { toast } from "@/lib/ohmtools/toast";

const CHECK_EVERY_MS = 60 * 60_000;

export function UpdatePrompt() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: (_url, registration) => setRegistration(registration) });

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
    if (!needRefresh) return;
    toast(m.app_update_ready(), {
      id: "app-update",
      duration: Infinity,
      action: { label: m.app_update_reload(), onClick: () => updateServiceWorker(true) },
      onDismiss: () => setNeedRefresh(false),
    });
  }, [needRefresh, setNeedRefresh, updateServiceWorker]);

  return null;
}
