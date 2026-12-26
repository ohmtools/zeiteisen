import { makeEventListener } from "@solid-primitives/event-listener";
import { type Accessor, createSignal } from "solid-js";

/** Whether the device has a connection, as far as the browser knows, for as long as its owner is there */
export function createOnline(): Accessor<boolean> {
  const [isOnline, setOnline] = createSignal(navigator.onLine);
  const look = () => void setOnline(navigator.onLine);
  makeEventListener(window, "online", look);
  makeEventListener(window, "offline", look);
  // A page in the browser's history hears of neither.
  makeEventListener(window, "pageshow", look);
  return isOnline;
}
