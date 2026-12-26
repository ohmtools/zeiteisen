import type { WorkerTimes } from "../../../worker/files";

/** How one start of the app went; the marks in ms since its navigation began, in their order */
export interface Start {
  /** In ms since 1970 */
  at: number;
  marks: Record<string, number>;
}

const CACHE = "zeiteisen-starts";
const ENTRY = "/starts.json";
const MOST = 20;

/** `App.tsx` sets them, for `startOf` */
export const MARKS = { ran: "scripts ran", drawn: "first picture" } as const;
export const mark = (name: keyof typeof MARKS) => performance.mark(MARKS[name]);

/** `worker`: only if the page came from it */
export function startOf(worker: WorkerTimes | null): Start {
  const at = Math.round(performance.timeOrigin);
  const [page] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];
  const own = Object.values(MARKS).flatMap((name) =>
    performance
      .getEntriesByName(name, "mark")
      .slice(0, 1)
      .map(({ startTime }): [string, number] => [name, startTime]),
  );
  const ofWorker: [string, number][] = worker
    ? [
        ["worker ran", worker.ran - at],
        ["request seen", worker.asked - at],
        ["cache opened", worker.opened - at],
        ["page found", worker.found - at],
        ["answered", worker.answered - at],
      ]
    : [];
  const marks: [string, number][] = [
    ...ofWorker,
    ["page received", page?.responseEnd ?? 0],
    ...own,
  ];
  return {
    at,
    marks: Object.fromEntries(
      marks.map(([name, time]) => [name, Math.round(time)]),
    ),
  };
}

/** Newest first. Not in the storage of the user's data: a start writes nothing there. */
export async function lastStarts(): Promise<Start[]> {
  try {
    const answer = await caches.match(ENTRY, { cacheName: CACHE });
    return answer ? await answer.json() : [];
  } catch {
    return [];
  }
}

export async function rememberStart(start: Start) {
  try {
    const starts = [start, ...(await lastStarts())].slice(0, MOST);
    const cache = await caches.open(CACHE);
    await cache.put(ENTRY, new Response(JSON.stringify(starts)));
  } catch {
    // They are only for the debug info.
  }
}
