import { afterEach, describe, expect, it } from "vitest";
import { saveCatalogMode, saveCatalogUrl, type KeyValueStore } from "@/lib/primitives/storage";
import { dropsCatalog, refreshScheduler, setLeaving, watchStoredSetting } from "@/lib/refresh";

function schedulerFinishedByHand({ ignored = false } = {}) {
  const runs: { stale: () => boolean; finish: () => void }[] = [];
  const clock = { now: 0, ignored };
  const scheduler = refreshScheduler({
    run: (stale) =>
      new Promise<void>((resolve) => {
        runs.push({ stale, finish: resolve });
      }),
    skip: () => clock.ignored,
    freshFor: 60_000,
    now: () => clock.now,
  });
  return { ...scheduler, runs, clock };
}

const finallyRan = () => new Promise((resolve) => setTimeout(resolve));

describe("refreshScheduler", () => {
  it("runs one refresh at a time, forced or not", async () => {
    const { start, runs } = schedulerFinishedByHand();
    start();
    start();
    start({ force: true });
    expect(runs).toHaveLength(1);
    runs[0].finish();
    await finallyRan();
    start({ force: true });
    expect(runs).toHaveLength(2);
  });

  it("skips a refresh within freshFor of the last one, unless forced", async () => {
    const { start, runs, clock } = schedulerFinishedByHand();
    start();
    runs[0].finish();
    await finallyRan();
    clock.now = 59_999;
    start();
    expect(runs).toHaveLength(1);
    start({ force: true });
    expect(runs).toHaveLength(2);
    runs[1].finish();
    await finallyRan();
    clock.now = 59_999 + 60_000;
    start();
    expect(runs).toHaveLength(3);
  });

  it("a restart drops the running refresh and starts at once", () => {
    const { start, runs } = schedulerFinishedByHand();
    start();
    start({ restart: true });
    expect(runs).toHaveLength(2);
    expect(runs[0].stale()).toBe(true);
    expect(runs[1].stale()).toBe(false);
  });

  it("a dropped refresh finishing late does not free the slot of the new one", async () => {
    const { start, runs } = schedulerFinishedByHand();
    start();
    start({ restart: true });
    runs[0].finish();
    await finallyRan();
    start({ force: true });
    expect(runs).toHaveLength(2);
  });

  it("reads nothing while ignored, but a restart still drops the running refresh", () => {
    const { start, runs, clock } = schedulerFinishedByHand();
    start();
    clock.ignored = true;
    start({ restart: true });
    expect(runs).toHaveLength(1);
    expect(runs[0].stale()).toBe(true);
    start({ force: true });
    expect(runs).toHaveLength(1);
  });

  it("cancel drops the running refresh and starts none, the restart after it runs at once", async () => {
    const { start, cancel, runs } = schedulerFinishedByHand();
    start();
    cancel();
    expect(runs).toHaveLength(1);
    expect(runs[0].stale()).toBe(true);
    start({ restart: true });
    expect(runs).toHaveLength(2);
    runs[0].finish();
    await finallyRan();
    expect(runs[1].stale()).toBe(false);
  });

  it("stop makes the running refresh stale and starts nothing more", () => {
    const { start, stop, runs } = schedulerFinishedByHand();
    start();
    stop();
    expect(runs[0].stale()).toBe(true);
    start({ restart: true });
    expect(runs).toHaveLength(1);
  });
});

describe("setLeaving", () => {
  afterEach(() => setLeaving(false));

  it("makes the running refresh stale and starts none while the page is on its way out", () => {
    const { start, runs } = schedulerFinishedByHand();
    start();
    setLeaving(true);
    expect(runs[0].stale()).toBe(true);
    start({ restart: true });
    expect(runs).toHaveLength(1);
    setLeaving(false);
    start({ restart: true });
    expect(runs).toHaveLength(2);
    expect(runs[1].stale()).toBe(false);
  });
});

describe("dropsCatalog", () => {
  const at = (mode: "auto" | "freeze" | "ignore", url: string | null = null) => ({ mode, url });

  it("drops the old catalog for another URL or on switching to ignore", () => {
    expect(dropsCatalog(at("auto"), at("auto", "https://example.org/c/"))).toBe(true);
    expect(dropsCatalog(at("freeze"), at("ignore"))).toBe(true);
    expect(dropsCatalog(at("auto"), at("ignore"))).toBe(true);
  });

  it("keeps it for the same setting, freezing, and leaving ignore", () => {
    expect(dropsCatalog(at("auto"), at("auto"))).toBe(false);
    expect(dropsCatalog(at("auto"), at("freeze"))).toBe(false);
    expect(dropsCatalog(at("ignore"), at("auto"))).toBe(false);
    expect(dropsCatalog(at("ignore"), at("ignore"))).toBe(false);
  });
});

describe("watchStoredSetting", () => {
  const memory = (): KeyValueStore => {
    const data = new Map<string, string>();
    return {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
    };
  };

  it("sees another tab ignore the catalog or point it elsewhere before any storage event", () => {
    const store = memory();
    const ignored = watchStoredSetting(store);
    expect(ignored()).toBe(false);
    saveCatalogMode("ignore", store);
    expect(ignored()).toBe(true);

    const moved = watchStoredSetting(store);
    saveCatalogUrl("https://example.org/c/", store);
    expect(moved()).toBe(true);
  });

  it("lets a download finish when another tab only freezes the catalog", () => {
    const store = memory();
    const dropped = watchStoredSetting(store);
    saveCatalogMode("freeze", store);
    expect(dropped()).toBe(false);
  });
});
