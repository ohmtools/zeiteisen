import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  onSettled,
} from "solid-js";

import type { App } from "~/state/app";
import type { Popup } from "~/state/open";

const PATIENCE = 3000;
const pause = (ms: number) => new Promise((over) => setTimeout(over, ms));
const load = (): Promise<typeof import("./open-link")> =>
  import("./open-link").catch(() => pause(2000).then(load));

const hasLink = () => location.hash.length > 1;
/** The link that a popup asks about */
export const linkIn = (popup: Popup | undefined) =>
  popup?.kind === "import" ? popup.link : undefined;

/** In place of the address that is there: one step back leaves the app. */
const goHome = () =>
  history.replaceState(history.state, "", import.meta.env.BASE_URL);

/**
 * Opens the link in the address, at the start and whenever another one comes. `false` as long as it is not
 * known which profile the first picture has to show
 */
export function followLinks(app: App): Accessor<boolean> {
  const { popup } = app.open;
  const [isRead, setRead] = createSignal(!hasLink());
  let reading: Promise<void> | undefined;
  /** One at a time: a link that comes while it waits is the one that it reads. */
  const read = () =>
    (reading ??= load().then(({ openLink }) => {
      reading = undefined;
      if (hasLink()) openLink(app, goHome);
    }));
  onSettled(() => {
    if (hasLink())
      void Promise.race([read(), pause(PATIENCE)]).then(() => setRead(true));
    else if (location.href !== new URL(import.meta.env.BASE_URL, origin).href)
      goHome();
    const look = () => void (hasLink() && read());
    addEventListener("hashchange", look);
    return () => removeEventListener("hashchange", look);
  });
  // The address keeps the link until the question about it is answered, for a page that is loaded anew.
  const isAsking = createMemo(() => linkIn(popup()) !== undefined);
  createEffect(isAsking, (isAsking, before) => {
    if (before && !isAsking) goHome();
  });
  return isRead;
}
