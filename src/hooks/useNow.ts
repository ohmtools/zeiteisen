import { useEffect, useState } from "react";

// The current time, refreshed every `every` ms. A `new Date()` in render
// would be cached by the React Compiler (it has no inputs), so anything that
// shows "now" or "today" reads it from here; a page left open overnight
// moves on by itself, and one coming back from the background (a phone app
// resumed the next morning) at once, not on the next tick.
export function useNow(every = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => setNow(new Date());
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    const timer = setInterval(tick, every);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", tick);
    };
  }, [every]);

  return now;
}
