import { createEffect, onSettled } from "solid-js";

import { readText, storeText } from "~/lib/device";
import { toast } from "~/lib/ohmtools/toasts";
import { reportStart } from "~/lib/start/app-files";
import { isInTabOfApple } from "~/lib/start/install-hint";
import { rememberStart, startOf } from "~/lib/start/last-starts";
import { keepOffline } from "~/lib/start/updates";
import { IOS_HINT } from "~/lib/storage";
import start from "~/lib/texts/start.json";
import startLate from "~/lib/texts/start-late.json";
import { isAtRest, UPDATE } from "~/state/at-rest";
import { textsOf } from "~/state/language";
import { isRefusing } from "~/state/stored";
import { createStandingToast } from "./standing-toast";

const text = textsOf(startLate);
const firstText = textsOf(start);

function isHintDue() {
  const { userAgent, platform, maxTouchPoints } = navigator;
  const { standalone } = navigator as { standalone?: boolean };
  const isInstalled = matchMedia("(display-mode: standalone)").matches;
  const device = { userAgent, platform, maxTouchPoints, standalone };
  return (
    isInTabOfApple({ ...device, isInstalled }) &&
    !IOS_HINT.read(readText(IOS_HINT.key))
  );
}

/** Offline, and new versions. In private windows of some browsers there is no such thing. */
async function followVersions(offer: (accept: () => void) => void) {
  if (import.meta.hot || !("serviceWorker" in navigator)) return;
  try {
    const registration = await keepOffline(`${import.meta.env.BASE_URL}sw.js`, {
      offer,
      isAtRest,
    });
    void rememberStart(startOf(await reportStart(registration)));
  } catch {
    // The next start tries again.
  }
}

/** What each start does once its first picture stands. `Later` calls it. */
export function afterStart() {
  createEffect(
    () => ({ isRefusing: isRefusing(), message: text("changeNotStored") }),
    ({ isRefusing, message }, before) => {
      if (isRefusing && !before?.isRefusing) toast.error(message);
    },
  );
  const hintToInstall = createStandingToast("install", () => ({
    type: "warning",
    title: text("addToHomeScreen"),
  }));
  const offerUpdate = createStandingToast(UPDATE, (onAction: () => void) => ({
    title: text("updateReady"),
    action: { label: firstText("reload"), onAction },
  }));
  onSettled(() => {
    if (isHintDue()) {
      hintToInstall(undefined);
      storeText(IOS_HINT.key, IOS_HINT.write(true));
    }
    void followVersions(offerUpdate);
  });
}
