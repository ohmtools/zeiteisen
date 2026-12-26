import { createRoot, flush } from "solid-js";
import { expect, test, vi } from "vitest";

import { createOnline } from "./online";

test.each<[string, Event]>([
  ["the network goes", new Event("offline")],
  [
    "the page comes back from the browser's history, where it heard nothing",
    new PageTransitionEvent("pageshow", { persisted: true }),
  ],
])("asks the browser again when %s", (_, event) => {
  const onLine = vi.spyOn(Navigator.prototype, "onLine", "get");
  onLine.mockReturnValue(true);
  const { isOnline, dispose } = createRoot((dispose) => ({
    isOnline: createOnline(),
    dispose,
  }));
  expect(isOnline()).toBe(true);
  onLine.mockReturnValue(false);
  dispatchEvent(event);
  flush();
  expect(isOnline()).toBe(false);
  dispose();
});
