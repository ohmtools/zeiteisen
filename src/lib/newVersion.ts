type Registration = Pick<
  ServiceWorkerRegistration,
  "active" | "installing" | "addEventListener" | "removeEventListener"
>;

export function watchForNewVersion(registration: Registration, offer: () => void): () => void {
  const found = () => {
    const next = registration.installing;
    // The very first worker brings the version the page already runs.
    if (!next || !registration.active) return;
    next.addEventListener("statechange", () => {
      if (next.state === "installed") offer();
    });
  };
  found();
  registration.addEventListener("updatefound", found);
  return () => registration.removeEventListener("updatefound", found);
}
