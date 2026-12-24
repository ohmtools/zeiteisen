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
export function reloadLosesNothing(): boolean {
  return (
    !inputAtStake() &&
    document.querySelector("[role=dialog], [role=alertdialog], header[inert]") === null
  );
}
