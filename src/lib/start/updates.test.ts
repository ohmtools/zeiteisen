import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { askHourly, followUpdates, takeWaiting } from "./updates";

type State = ServiceWorkerState;

class Worker extends EventTarget {
  state: State = "installing";
  messages: unknown[] = [];
  postMessage(message: unknown) {
    this.messages.push(message);
  }
  become(...states: State[]) {
    for (const state of states) {
      this.state = state;
      this.dispatchEvent(new Event("statechange"));
    }
  }
}

class Registration extends EventTarget {
  installing: Worker | null = null;
  waiting: Worker | null = null;
  active: Worker | null = null;
  find() {
    const worker = new Worker();
    this.installing = worker;
    this.dispatchEvent(new Event("updatefound"));
    return worker;
  }
  /** Installed, and waiting for its turn */
  finds() {
    const worker = this.find();
    this.installing = null;
    this.waiting = worker;
    worker.become("installed");
    return worker;
  }
  real = () => this as unknown as ServiceWorkerRegistration;
}

const workerIn = (state: State) => Object.assign(new Worker(), { state });

let registration: Registration;
let isAtRest = true;
const offer = vi.fn<(accept: () => void) => void>();
const reload = vi.fn();
const follow = () =>
  followUpdates(registration.real(), {
    offer,
    isAtRest: () => isAtRest,
    reload,
  });

beforeEach(() => {
  vi.useFakeTimers();
  registration = new Registration();
  isAtRest = true;
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

test("the first worker is no new version, the next one is, each once", () => {
  registration.installing = new Worker();
  const first = registration.installing;
  follow();
  registration.installing = null;
  registration.active = first;
  first.become("installed", "activating", "activated");
  expect(offer).not.toHaveBeenCalled();
  registration.finds();
  expect(offer).toHaveBeenCalledOnce();
  registration.finds();
  expect(offer).toHaveBeenCalledTimes(2);
  expect(reload).not.toHaveBeenCalled();
});

test("one that waits already is offered, one that fails to install is not", () => {
  registration.active = workerIn("activated");
  registration.waiting = workerIn("installed");
  follow();
  expect(offer).toHaveBeenCalledOnce();
  registration.find().become("redundant");
  expect(offer).toHaveBeenCalledOnce();
});

test("one that came without an event is found by looking", () => {
  registration.active = workerIn("activated");
  const look = follow();
  registration.waiting = workerIn("installed");
  look();
  look();
  expect(offer).toHaveBeenCalledOnce();
});

test("accepted, it is let in, and the page is loaded anew once it is active", async () => {
  registration.active = workerIn("activated");
  follow();
  const worker = registration.finds();
  const [accept] = offer.mock.calls[0];
  accept();
  accept();
  expect(worker.messages).toEqual([{ type: "SKIP_WAITING" }]);
  worker.become("activating");
  await vi.advanceTimersByTimeAsync(0);
  expect(reload).not.toHaveBeenCalled();
  worker.become("activated");
  await vi.runAllTimersAsync();
  expect(reload).toHaveBeenCalledOnce();
});

test("a worker that does not take over holds nobody up for more than 3 s", async () => {
  registration.waiting = workerIn("installed");
  void takeWaiting(registration.real(), reload);
  await vi.advanceTimersByTimeAsync(2900);
  expect(reload).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200);
  expect(reload).toHaveBeenCalledOnce();
});

test.each([undefined, new Registration().real()])(
  "without one that waits the page is loaded anew at once",
  async (registration) => {
    await takeWaiting(registration, reload);
    expect(reload).toHaveBeenCalledOnce();
  },
);

test("let in by another tab, this one goes along if nothing is lost by it", async () => {
  registration.active = workerIn("activated");
  follow();
  const worker = registration.finds();
  registration.waiting = null;
  worker.become("activating", "activated");
  await vi.runAllTimersAsync();
  expect(reload).toHaveBeenCalledOnce();
});

test("else it is offered here, too, and nothing happens by itself", async () => {
  isAtRest = false;
  registration.active = workerIn("activated");
  follow();
  const worker = registration.finds();
  registration.waiting = null;
  worker.become("activating", "activated");
  isAtRest = true;
  await vi.runAllTimersAsync();
  expect(reload).not.toHaveBeenCalled();
  expect(offer).toHaveBeenCalledTimes(2);
  const [accept] = offer.mock.calls[1];
  accept();
  await vi.runAllTimersAsync();
  expect(reload).toHaveBeenCalledOnce();
});

test("it is asked for once an hour, only while the app is looked at and online", () => {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const device = { onLine: true };
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", device);
  const ask = vi.fn();
  askHourly(ask);
  const comeBackAfter = (minutes: number) => {
    vi.setSystemTime(Date.now() + minutes * 60_000);
    page.dispatchEvent(new Event("visibilitychange"));
  };
  comeBackAfter(59);
  expect(ask).not.toHaveBeenCalled();
  comeBackAfter(2);
  expect(ask).toHaveBeenCalledOnce();
  comeBackAfter(30);
  expect(ask).toHaveBeenCalledOnce();
  page.visibilityState = "hidden";
  comeBackAfter(60);
  page.visibilityState = "visible";
  device.onLine = false;
  comeBackAfter(1);
  expect(ask).toHaveBeenCalledOnce();
  device.onLine = true;
  comeBackAfter(1);
  expect(ask).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(80 * 60_000);
  expect(ask).toHaveBeenCalledTimes(3);
  vi.unstubAllGlobals();
});
