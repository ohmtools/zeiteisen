import { useEffect, useRef } from "react";

export function useStorageSync(keys: readonly string[], reload: () => void) {
  const latest = useRef({ keys, reload });
  useEffect(() => {
    latest.current = { keys, reload };
  });

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || latest.current.keys.includes(event.key)) latest.current.reload();
    };
    // A page back from the back/forward cache missed every event meanwhile.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) latest.current.reload();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
}
