// How a new version of an app comes. Knows nothing of this one, so that it can move into the design.

/** Without an answer of the new version's worker the page is loaded anew all the same. */
const PATIENCE = 3000;
const HOUR = 3_600_000;
/** Time enough to install a new version */
const LATER = 5000;

interface Options {
  /** Says that there is a new version, again if it is called again */
  offer: (accept: () => void) => void;
  /** Whether nothing would be lost by loading the page anew right now */
  isAtRest: () => boolean;
  reload: () => void;
}

/** Lets a waiting version in, if there is one, and loads the page anew. */
export async function takeWaiting(
  registration: ServiceWorkerRegistration | undefined,
  reload: () => void,
) {
  const waiting = registration?.waiting;
  if (waiting)
    await new Promise<void>((resolve) => {
      waiting.addEventListener("statechange", () => {
        if (waiting.state === "activated") resolve();
      });
      setTimeout(resolve, PATIENCE);
      waiting.postMessage({ type: "SKIP_WAITING" });
    });
  reload();
}

/**
 * Offers each new version as soon as it waits. Where the person accepts it, the page is loaded anew. The other
 * tabs go along if nothing is lost by it, else they offer it, too.
 */
export function followUpdates(
  registration: ServiceWorkerRegistration,
  { offer, isAtRest, reload }: Options,
) {
  // The very first worker is no new version.
  const known = new WeakSet<ServiceWorker>();
  const { active, waiting, installing } = registration;
  const first = active ?? waiting ?? installing;
  if (first) known.add(first);

  let isWanted = false;
  const accept = () => {
    if (isWanted) return;
    isWanted = true;
    void takeWaiting(registration, reload);
  };

  /** WebKit now and then installs one without any event: so this may be called at any time. */
  function look() {
    const { installing, waiting, active } = registration;
    for (const worker of [installing, waiting, active]) {
      if (!worker || known.has(worker)) continue;
      known.add(worker);
      const react = () => {
        if (worker.state === "installed") offer(accept);
        // Another tab has let it in: nothing waits any more.
        if (worker.state !== "activated" || isWanted) return;
        if (isAtRest()) accept();
        else offer(accept);
      };
      worker.addEventListener("statechange", react);
      react();
    }
  }
  registration.addEventListener("updatefound", look);
  look();
  return look;
}

/** An app may stay open for days: once an hour it asks for a new version, only while it is looked at. */
export function askHourly(ask: () => void) {
  let last = Date.now();
  const look = () => {
    if (document.visibilityState !== "visible" || !navigator.onLine) return;
    if (Date.now() - last < HOUR) return;
    last = Date.now();
    ask();
  };
  document.addEventListener("visibilitychange", look);
  setInterval(look, HOUR / 6);
}

/** Keeps the app on the device, and up to date */
export async function keepOffline(
  address: string,
  options: Omit<Options, "reload">,
): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register(address, {
    updateViaCache: "none",
  });
  const look = followUpdates(registration, {
    offer: options.offer,
    // On the first visit no worker serves the page: there a new one gets in by itself, not because a tab wants it.
    isAtRest: () => !!navigator.serviceWorker.controller && options.isAtRest(),
    reload: () => location.reload(),
  });
  setTimeout(look, LATER);
  askHourly(() => {
    registration.update().then(
      () => setTimeout(look, LATER),
      // Another time
      () => {},
    );
  });
  return registration;
}
