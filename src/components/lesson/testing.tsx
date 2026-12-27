import { renderApp } from "~/components/testing";
import type { CatalogMode } from "~/lib/model/catalog";
import type { Profile } from "~/lib/model/profile";
import { toast } from "~/lib/ohmtools/toasts";
import type { App } from "~/state/app";
// Fetched before the first test, not within its time
import "./lesson-dialogs";
import { LessonPopups } from "./lesson-popups";

/** The dialogs of a class in an app with this profile, and a button that opens one */
export function renderDialogs(
  given: Profile,
  press: (app: App) => void,
  mode?: CatalogMode,
): App {
  // It would lie over the buttons.
  toast.dismiss();
  const app = renderApp({ profiles: [given], mode }, () => (
    <>
      <button type="button" onClick={() => press(app)}>
        Öffnen
      </button>
      <LessonPopups />
    </>
  ));
  return app;
}

/** What `read` finds in every picture, each once, until `stop` */
export function seenBy<Seen>(read: () => Seen) {
  const seen = new Set<Seen>();
  let next = requestAnimationFrame(function look() {
    seen.add(read());
    next = requestAnimationFrame(look);
  });
  return {
    stop: () => {
      cancelAnimationFrame(next);
      return [...seen];
    },
  };
}
