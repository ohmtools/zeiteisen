import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { reloadNewest } from "@/lib/reload";

const reload = vi.fn();
const withWorker = (waiting: unknown) =>
  // No `controller`: a page no worker controls, the very first visit.
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: async () => ({ waiting }) } });

beforeEach(() => {
  reload.mockClear();
  vi.useFakeTimers();
  vi.stubGlobal("location", { reload });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function worker() {
  const target = Object.assign(new EventTarget(), { state: "installed", postMessage: vi.fn() });
  const become = (state: string) => {
    target.state = state;
    target.dispatchEvent(new Event("statechange"));
  };
  return { target, become };
}

it("lets a waiting version take over, then reloads", async () => {
  const { target, become } = worker();
  withWorker(target);
  await reloadNewest();
  expect(target.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
  become("activating");
  expect(reload).not.toHaveBeenCalled();
  become("activated");
  expect(reload).toHaveBeenCalledOnce();
});

it("reloads anyway when the waiting version does not take over", async () => {
  withWorker(worker().target);
  await reloadNewest();
  expect(reload).not.toHaveBeenCalled();
  vi.advanceTimersByTime(3000);
  expect(reload).toHaveBeenCalledOnce();
});

it("reloads at once with nothing waiting, or without service workers", async () => {
  withWorker(null);
  await reloadNewest();
  vi.stubGlobal("navigator", {});
  await reloadNewest();
  expect(reload).toHaveBeenCalledTimes(2);
});
