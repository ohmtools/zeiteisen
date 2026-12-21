import { useEffect, useState } from "react";

// Whether the browser thinks it has a network. Only used to explain an empty
// or unusable catalog: the app itself never needs the network, so this never
// blocks anything.
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    // A safeguard for browsers that drop the events for a page in the
    // back/forward cache; Chromium delivers them late, on its return.
    window.addEventListener("pageshow", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("pageshow", update);
    };
  }, []);

  return online;
}
