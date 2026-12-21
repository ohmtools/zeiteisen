import type { CatalogMode } from "@/lib/primitives/catalog";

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
    if (stopped) return;
    if (restart) cancel();
    if (skip() || running) return;
    if (!force && !restart && now() - last < freshFor) return;
    running = true;
    last = now();
    const mine = generation;
    void run(() => stopped || mine !== generation).finally(() => {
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

export function dropsCatalog(before: CatalogSetting, after: CatalogSetting): boolean {
  return before.url !== after.url || (after.mode === "ignore" && before.mode !== "ignore");
}
