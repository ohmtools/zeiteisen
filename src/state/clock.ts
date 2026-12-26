import { makeEventListener } from "@solid-primitives/event-listener";
import { type Accessor, createSignal, onCleanup } from "solid-js";

import { type Moment, momentNow } from "~/lib/days";

const MINUTE = 60_000;

/** The device's wall clock: another moment with every minute, and at once when the app comes back */
export function createClock(): Accessor<Moment> {
  const [now, setNow] = createSignal(momentNow(), {
    equals: (one, other) =>
      one.day === other.day && one.minutes === other.minutes,
  });
  let timer: ReturnType<typeof setTimeout>;
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(tick, MINUTE - (Date.now() % MINUTE));
  };
  const tick = () => {
    setNow(momentNow());
    wait();
  };
  wait();
  // A phone stops the timers of an app in the background.
  makeEventListener(document, "visibilitychange", tick);
  makeEventListener(window, "pageshow", tick);
  onCleanup(() => clearTimeout(timer));
  return now;
}
