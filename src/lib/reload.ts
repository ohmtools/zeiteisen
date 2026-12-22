const TAKEOVER_LIMIT_MS = 3000;

export async function reloadNewest(): Promise<void> {
  try {
    const waiting = (await navigator.serviceWorker?.getRegistration())?.waiting;
    if (waiting) {
      // Not `controllerchange`: a page no worker controls never gets it.
      waiting.addEventListener("statechange", () => {
        if (waiting.state === "activated") location.reload();
      });
      setTimeout(() => location.reload(), TAKEOVER_LIMIT_MS);
      waiting.postMessage({ type: "SKIP_WAITING" });
      return;
    }
  } catch {
    // No service worker.
  }
  location.reload();
}
