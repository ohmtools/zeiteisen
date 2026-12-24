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

const FIELD = "input:not([type=file], [type=checkbox], [aria-hidden=true]), textarea";

type UserData =
  | "profiles"
  | "notes"
  | "dates"
  | "locations"
  | "degrees"
  | "catalogMode"
  | "catalogUrl";

const unsaved = new Set<UserData>();

export function setUnsaved(what: UserData, refused: boolean): void {
  if (refused) unsaved.add(what);
  else unsaved.delete(what);
}

export function inputAtStake(): boolean {
  return (
    unsaved.size > 0 ||
    Boolean(document.activeElement?.matches(FIELD)) ||
    document.querySelector(`[role=dialog] :is(${FIELD})`) !== null
  );
}

// The shell makes its header inert under every page (the settings on a phone).
// "Undo" sits in a success toast, the update's "Reload" in a plain one.
const HELD_BY =
  "[role=dialog], [role=alertdialog], header[inert], [data-sonner-toast][data-type=success] [data-action]";

export function reloadLosesNothing(): boolean {
  return !inputAtStake() && document.querySelector(HELD_BY) === null;
}

const RETRY_MS = 1000;
let retry: ReturnType<typeof setTimeout> | undefined;

export function reloadOnceNothingIsLost(wanted: () => boolean): void {
  clearTimeout(retry);
  if (!wanted()) return;
  if (reloadLosesNothing()) location.reload();
  else retry = setTimeout(() => reloadOnceNothingIsLost(wanted), RETRY_MS);
}

const RELOADED_KEY = "tt.reloaded";
const ANSWER_LIMIT_MS = 5000;

// A reload without an answer (offline and no service worker, dead Wi-Fi, which
// `navigator.onLine` misses) leaves the browser's error page in place of the
// running app.
async function pageAnswers(): Promise<boolean> {
  try {
    const signal = AbortSignal.timeout(ANSWER_LIMIT_MS);
    return (await fetch(location.href, { cache: "no-store", signal })).ok;
  } catch {
    return false;
  }
}

export async function reloadForMissingPart(): Promise<void> {
  if (inputAtStake() || !(await pageAnswers()) || inputAtStake()) return;
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {
    return;
  }
  location.reload();
}
