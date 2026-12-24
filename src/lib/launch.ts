export type Resume = {
  // `Date.now()` ms: iOS may stop `performance.now()` while a suspended app sleeps.
  at: number;
  hiddenFor: number;
  frameAfter: number | null;
  restored: boolean;
};

export type LoggedError = { at: number; message: string };

export type WorkerLaunch = {
  created: number | null;
  started: number;
  navigations: number[];
  answered: number;
};

const MAX_ENTRIES = 10;

// In memory only, nothing outlives the page. In the entry chunk: keep it tiny.
export const launch = {
  visibleAtStart: true,
  worker: null as WorkerLaunch | null,
  resumes: [] as Resume[],
  errors: [] as LoggedError[],
};

export const MARK_MAIN = "zeiteisen:main";
export const MARK_COMMIT = "zeiteisen:first-commit";
export const MARK_FRAME = "zeiteisen:first-frame";
export const MARK_DEFERRED = "zeiteisen:deferred";

export function mark(name: string): void {
  try {
    performance.mark(name);
  } catch {}
}

function push<T>(list: T[], item: T): void {
  list.push(item);
  if (list.length > MAX_ENTRIES) list.shift();
}

// `null` after a second: a page hidden again right away gets no frame.
function untilNextFrame(done: (ms: number | null) => void): void {
  const start = performance.now();
  let settled = false;
  const settle = (ms: number | null) => {
    if (settled) return;
    settled = true;
    done(ms);
  };
  requestAnimationFrame(() => settle(Math.round(performance.now() - start)));
  setTimeout(() => settle(null), 1000);
}

// Safari reports no `workerStart`, so the worker tells its own side
// (`public/sw-launch.js`).
function askWorker(): void {
  try {
    const controller = navigator.serviceWorker?.controller;
    if (!controller) return;
    const channel = new MessageChannel();
    channel.port1.onmessage = (event: MessageEvent<WorkerLaunch>) => {
      launch.worker = event.data;
    };
    controller.postMessage({ type: "zeiteisen:launch" }, [channel.port2]);
  } catch {}
}

export function startLaunchLog(): void {
  mark(MARK_MAIN);
  launch.visibleAtStart = document.visibilityState === "visible";
  askWorker();
  let hiddenAt = document.visibilityState === "hidden" ? Date.now() : null;

  const resumed = (restored: boolean) => {
    const at = Date.now();
    const resume: Resume = {
      at,
      hiddenFor: hiddenAt === null ? 0 : at - hiddenAt,
      frameAfter: null,
      restored,
    };
    hiddenAt = null;
    push(launch.resumes, resume);
    untilNextFrame((ms) => {
      resume.frameAfter = ms;
    });
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else resumed(false);
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) resumed(true);
  });
  window.addEventListener("error", (event) => {
    push(launch.errors, { at: Date.now(), message: String(event.message || event.error) });
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason: unknown = event.reason;
    push(launch.errors, {
      at: Date.now(),
      message:
        "unhandled rejection: " + (reason instanceof Error ? reason.message : String(reason)),
    });
  });
}

export function markFirstRender(): void {
  if (performance.getEntriesByName(MARK_COMMIT).length > 0) return;
  mark(MARK_COMMIT);
  untilNextFrame(() => mark(MARK_FRAME));
}
