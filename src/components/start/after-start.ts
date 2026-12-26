import { createEffect, onSettled } from "solid-js";

import { readText, storeText } from "~/lib/device";
import { createStandingToast } from "~/lib/ohmtools/standing-toast";
import { toast } from "~/lib/ohmtools/toasts";
import { createOffline } from "~/lib/ohmtools/updates";
import { reportStart } from "~/lib/start/app-files";
import { isInTabOfApple } from "~/lib/start/install-hint";
import { rememberStart, startOf } from "~/lib/start/last-starts";
import { IOS_HINT } from "~/lib/storage";
import start from "~/lib/texts/start.json";
import startLate from "~/lib/texts/start-late.json";
import { isAtRest } from "~/state/at-rest";
import { textsOf } from "~/state/language";
import { isRefusing } from "~/state/stored";

const text = textsOf({ ...start, ...startLate });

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
  createOffline(`${import.meta.env.BASE_URL}sw.js`, {
    text,
    isAtRest,
    onRegistered: async (registration) =>
      rememberStart(startOf(await reportStart(registration))),
  });
  onSettled(() => {
    if (isHintDue()) {
      hintToInstall(undefined);
      storeText(IOS_HINT.key, IOS_HINT.write(true));
    }
  });
}
