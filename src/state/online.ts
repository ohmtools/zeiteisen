import { makeEventListener } from "@solid-primitives/event-listener";
import { type Accessor, createSignal } from "solid-js";

/** Whether the device has a connection, as far as the browser knows, for as long as its owner is there */
export function createOnline(): Accessor<boolean> {
  const [isOnline, setOnline] = createSignal(navigator.onLine);
  const look = () => void setOnline(navigator.onLine);
  makeEventListener(window, "online", look);
  makeEventListener(window, "offline", look);
  return isOnline;
}
