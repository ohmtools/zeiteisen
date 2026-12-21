// Reloads into the newest version, for the update toast and the error screen: a
// new service worker waits for exactly this, and a plain reload would start the
// old version again, on the error screen the failed one. Its own state is
// watched, not `controllerchange`: a page no worker controls (the very first
// visit) never gets that one. Nothing waiting: the newest version is active
// already (or there is no worker), a plain reload gets it. Reloads anyway should
// the new worker not take over within a few seconds.
export async function reloadNewest(): Promise<void> {
  try {
    const waiting = (await navigator.serviceWorker?.getRegistration())?.waiting;
    if (waiting) {
      waiting.addEventListener("statechange", () => {
        if (waiting.state === "activated") location.reload();
      });
      setTimeout(() => location.reload(), 3000);
      waiting.postMessage({ type: "SKIP_WAITING" });
      return;
    }
  } catch {
    // No service worker to ask: a plain reload.
  }
  location.reload();
}
