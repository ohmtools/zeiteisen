import type { CatalogMode } from "@/lib/primitives/catalog";
import { loadCatalogMode, loadCatalogUrl, type KeyValueStore } from "@/lib/primitives/storage";

// A restore or "Delete data…" has written storage and the reload is on its way: a
// refresh finishing on the old page would put its dates and cache back over it.
let leaving = false;

export function setLeaving(next: boolean): void {
  leaving = next;
}

export function isLeaving(): boolean {
  return leaving;
}

export type RefreshStart = (options?: { force?: boolean; restart?: boolean }) => void;

export function refreshScheduler({
  run,
  skip,
  freshFor,
  now = Date.now,
}: {
  run: (stale: () => boolean) => Promise<void>;
  skip: () => boolean;
  freshFor: number;
  now?: () => number;
}): { start: RefreshStart; cancel: () => void; stop: () => void } {
  let stopped = false;
  let running = false;
  let generation = 0;
  let last = -Infinity;

  const cancel = () => {
    generation += 1;
    running = false;
  };

  const start: RefreshStart = ({ force = false, restart = false } = {}) => {
    if (stopped || leaving) return;
    if (restart) cancel();
    if (skip() || running) return;
    if (!force && !restart && now() - last < freshFor) return;
    running = true;
    last = now();
    const mine = generation;
    void run(() => stopped || leaving || mine !== generation).finally(() => {
      if (mine === generation) running = false;
    });
  };

  return {
    start,
    cancel,
    stop: () => {
      stopped = true;
    },
  };
}

export type CatalogSetting = { mode: CatalogMode; url: string | null };

// `freeze` is the mode that keeps what the catalog brought (user decision).
export function dropsCatalog(before: CatalogSetting, after: CatalogSetting): boolean {
  return before.url !== after.url || (after.mode === "ignore" && before.mode !== "ignore");
}

// Read from storage: another tab's `storage` event may come after the download.
export function watchStoredSetting(store?: KeyValueStore): () => boolean {
  const read = (): CatalogSetting => ({ mode: loadCatalogMode(store), url: loadCatalogUrl(store) });
  const before = read();
  return () => dropsCatalog(before, read());
}
