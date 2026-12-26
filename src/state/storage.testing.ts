import { vi } from "vitest";

/** This tab hears that another one has stored something under a key, without the wait until that has settled. */
export function hearStorage(key: string) {
  const heard: (() => void)[] = [];
  const waits = vi
    .spyOn(globalThis, "setTimeout")
    .mockImplementation((hear) => heard.push(hear as () => void) as never);
  dispatchEvent(new StorageEvent("storage", { key }));
  waits.mockRestore();
  for (const hear of heard) hear();
}
