import { expect, it, vi } from "vitest";
import { watchForNewVersion } from "@/lib/newVersion";

type State = ServiceWorkerState;

function worker(state: State = "installing") {
  const target = Object.assign(new EventTarget(), { state });
  const become = (...states: State[]) => {
    for (const next of states) {
      target.state = next;
      target.dispatchEvent(new Event("statechange"));
    }
  };
  return { target: target as unknown as ServiceWorker, become };
}

function registered({
  active = null,
  installing = null,
}: { active?: ServiceWorker | null; installing?: ServiceWorker | null } = {}) {
  const registration = Object.assign(new EventTarget(), { active, installing });
  const finds = (installing: ServiceWorker) => {
    registration.installing = installing;
    registration.dispatchEvent(new Event("updatefound"));
  };
  return { registration, finds };
}

it("the first visit is offered the next version, not the one it came with", () => {
  const first = worker();
  const { registration, finds } = registered({ installing: first.target });
  const offer = vi.fn();
  watchForNewVersion(registration, offer);
  first.become("installed", "activating", "activated");
  expect(offer).not.toHaveBeenCalled();

  registration.active = first.target;
  const next = worker();
  finds(next.target);
  expect(offer).not.toHaveBeenCalled();
  // No page it controls keeps it waiting.
  next.become("installed", "activating", "activated");
  expect(offer).toHaveBeenCalledOnce();
});

it("every later version is offered again", () => {
  const { registration, finds } = registered({ active: worker("activated").target });
  const offer = vi.fn();
  const stop = watchForNewVersion(registration, offer);
  for (const next of [worker(), worker()]) {
    finds(next.target);
    next.become("installed");
  }
  expect(offer).toHaveBeenCalledTimes(2);
  stop();
  const late = worker();
  finds(late.target);
  late.become("installed");
  expect(offer).toHaveBeenCalledTimes(2);
});

it("a version found before the watch began is offered, one that fails to install is not", () => {
  const found = worker();
  const { registration, finds } = registered({
    active: worker("activated").target,
    installing: found.target,
  });
  const offer = vi.fn();
  watchForNewVersion(registration, offer);
  found.become("installed");
  expect(offer).toHaveBeenCalledOnce();
  const broken = worker();
  finds(broken.target);
  broken.become("redundant");
  expect(offer).toHaveBeenCalledOnce();
});
