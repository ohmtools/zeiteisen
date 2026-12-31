import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { updateNow } from "./update-now";

const reload = vi.fn();

/** A worker that a page may tell to take over */
class Worker extends EventTarget {
  state = "installing";
  postMessage() {
    this.state = "activated";
    this.dispatchEvent(new Event("statechange"));
  }
}

let registration: {
  installing: Worker | null;
  waiting: Worker | null;
  update: () => Promise<unknown>;
};

beforeEach(() => {
  vi.useFakeTimers();
  reload.mockClear();
  registration = { installing: null, waiting: null, update: async () => {} };
  vi.stubGlobal("navigator", {
    serviceWorker: { getRegistration: async () => registration },
  });
  vi.stubGlobal("location", { reload });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A version is found and has its files, or not, some time later. */
const finds = (state: "installed" | "redundant") => async () => {
  const next = new Worker();
  registration.installing = next;
  setTimeout(() => {
    next.state = state;
    registration.installing = null;
    if (state === "installed") registration.waiting = next;
  }, 1000);
};

async function result() {
  const updated = updateNow();
  await vi.advanceTimersByTimeAsync(2000);
  return updated;
}

it("loads the page anew once a new version has all its files", async () => {
  registration.update = finds("installed");
  const updated = updateNow();
  await vi.advanceTimersByTimeAsync(500);
  expect(reload).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  expect(await updated).toBe("loadsAnew");
  expect(registration.waiting?.state).toBe("activated");
  expect(reload).toHaveBeenCalledOnce();
});

it("leaves the page alone where there is nothing newer", async () => {
  expect(await result()).toBe("upToDate");
  expect(reload).not.toHaveBeenCalled();
});

it("says so where the server does not answer, or not with all files", async () => {
  registration.update = finds("redundant");
  expect(await result()).toBe("noServer");
  registration.update = () => Promise.reject(new Error("no network"));
  expect(await result()).toBe("noServer");
  expect(reload).not.toHaveBeenCalled();
});

it("takes a version that already waits also without a network", async () => {
  registration.waiting = new Worker();
  registration.update = () => Promise.reject(new Error("no network"));
  expect(await result()).toBe("loadsAnew");
  expect(reload).toHaveBeenCalledOnce();
});

it("asks the server for the page where no worker keeps it", async () => {
  vi.stubGlobal("navigator", {});
  expect(await result()).toBe("loadsAnew");
  expect(reload).toHaveBeenCalledOnce();
});
