import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  inputAtStake,
  reloadLosesNothing,
  reloadNewest,
  reloadOnceNothingIsLost,
  setUnsaved,
} from "@/lib/reload";

const reload = vi.fn();
const uncontrolledPage = (waiting: unknown) =>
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
  uncontrolledPage(target);
  await reloadNewest();
  expect(target.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
  become("activating");
  expect(reload).not.toHaveBeenCalled();
  become("activated");
  expect(reload).toHaveBeenCalledOnce();
});

it("reloads anyway when the waiting version does not take over", async () => {
  uncontrolledPage(worker().target);
  await reloadNewest();
  expect(reload).not.toHaveBeenCalled();
  vi.advanceTimersByTime(3000);
  expect(reload).toHaveBeenCalledOnce();
});

it("reloads at once with nothing waiting, or without service workers", async () => {
  uncontrolledPage(null);
  await reloadNewest();
  vi.stubGlobal("navigator", {});
  await reloadNewest();
  expect(reload).toHaveBeenCalledTimes(2);
});

const page = ({ focused = false, open = [] as string[] } = {}) =>
  vi.stubGlobal("document", {
    activeElement: { matches: () => focused },
    querySelector: (selector: string) =>
      open.some((one) => selector.includes(one)) ? { selector } : null,
  });

it("a version another tab let in reloads this one only if nothing is lost", () => {
  page();
  expect(reloadLosesNothing()).toBe(true);
  page({ focused: true });
  expect(reloadLosesNothing()).toBe(false);
  for (const open of ["[role=dialog] ", "[role=alertdialog]", "header[inert]", "[data-action]"]) {
    page({ open: [open] });
    expect(reloadLosesNothing()).toBe(false);
  }
});

it("a missing part of the app reloads the page unless something typed would go", () => {
  page({ open: ["[role=alertdialog]", "header[inert]"] });
  expect(inputAtStake()).toBe(false);
  page({ open: ["[role=dialog] "] });
  expect(inputAtStake()).toBe(true);
});

it("a change the browser refused to store keeps the page from reloading by itself", () => {
  page();
  setUnsaved("notes", true);
  setUnsaved("profiles", true);
  setUnsaved("notes", false);
  expect(reloadLosesNothing()).toBe(false);
  setUnsaved("profiles", false);
  expect(reloadLosesNothing()).toBe(true);
});

it("a reload nobody waits for comes once nothing is lost any more, and only once: a second one would start it over", () => {
  page({ open: ["[role=dialog] "] });
  reloadOnceNothingIsLost(() => true);
  vi.advanceTimersByTime(60_000);
  expect(reload).not.toHaveBeenCalled();
  page();
  vi.advanceTimersByTime(60_000);
  expect(reload).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("a reload no longer wanted does not come, and nothing goes on checking", () => {
  let wanted = true;
  page({ focused: true });
  reloadOnceNothingIsLost(() => wanted);
  reloadOnceNothingIsLost(() => wanted);
  expect(vi.getTimerCount()).toBe(1);
  wanted = false;
  page();
  vi.advanceTimersByTime(60_000);
  expect(reload).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
