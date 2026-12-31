import { reloadNewest } from "~/lib/ohmtools/newest";

/** In ms. Asked again and again: WebKit now and then installs a version without any event. */
const PAUSE = 200;

/** `loadsAnew`: as the new version, or from the server where no worker keeps the app on the device */
export type Updated = "loadsAnew" | "upToDate" | "noServer";

/** Fetches the newest version, if there is one, and loads the page anew as it. */
export async function updateNow(): Promise<Updated> {
  const registration = await navigator.serviceWorker?.getRegistration();
  let isServerThere = true;
  await registration?.update().catch(() => (isServerThere = false));
  const next = registration?.installing;
  while (registration?.installing)
    await new Promise((over) => setTimeout(over, PAUSE));
  if (!registration || registration.waiting) {
    await reloadNewest();
    return "loadsAnew";
  }
  // Some of its files did not come.
  const isLost = next?.state === "redundant";
  return isServerThere && !isLost ? "upToDate" : "noServer";
}
