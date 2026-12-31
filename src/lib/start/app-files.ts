import type { WorkerTimes } from "../../../worker/files";

const PATIENCE = 2000;

/**
 * Tells the worker that the first picture is there: it completes its files if some are gone, and clears away
 * those of versions before. It answers with the times of this start, `null` if the page did not come from it.
 */
export async function reportStart(
  registration: ServiceWorkerRegistration,
): Promise<WorkerTimes | null> {
  const { active } = registration;
  if (!active) return null;
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise<WorkerTimes | null>((resolve) => {
    port1.onmessage = ({ data }) => resolve(data);
    // An older worker says nothing.
    setTimeout(resolve, PATIENCE, null);
  });
  active.postMessage({ type: "STARTED" }, [port2]);
  return answer;
}

const attempt = async <T>(work: () => Promise<T>): Promise<T | undefined> => {
  try {
    return await work();
  } catch {
    // The rest goes all the same.
    return undefined;
  }
};

const SERVER_PATIENCE = 5000;
/**
 * Being online says nothing: a Wi-Fi may lead nowhere. Asked for as the browser itself asks for it, since a
 * server may refuse a `HEAD`; the worker does not answer for its own file.
 */
export const isServerThere = (home: string): Promise<boolean> =>
  fetch(`${home}sw.js`, {
    cache: "no-store",
    signal: AbortSignal.timeout(SERVER_PATIENCE),
  }).then(
    ({ ok }) => ok,
    () => false,
  );

/**
 * Deletes the app's own files and their worker, before the page is loaded anew. A second tab may keep the
 * worker alive all the same: at the next start it fetches the files again. `home`: the app's address. Another
 * app below the same origin keeps its own. A broken browser may never answer: that is not waited for.
 */
export const forgetAppFiles = (home: string): Promise<void> =>
  Promise.race([
    forgetAll(home),
    new Promise<void>((over) => setTimeout(over, PATIENCE)),
  ]);

async function forgetAll(home: string) {
  const registrations = await attempt(() =>
    navigator.serviceWorker.getRegistrations(),
  );
  for (const registration of registrations ?? [])
    if (registration.scope === home)
      await attempt(() => registration.unregister());
  for (const name of (await attempt(() => caches.keys())) ?? [])
    if (name.endsWith(`-${home}`) || !/-https?:/.test(name))
      await attempt(() => caches.delete(name));
}
