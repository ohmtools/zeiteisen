// What happens where a late part of an app does not come. Knows nothing of this one.

/** When the page was last loaded anew for it, in ms since 1970 */
const RELOADED_KEY = "tt.reloaded";
const MINUTE = 60_000;
const PATIENCE = 5000;

/** Whether the server has another version of the page. Being online says nothing: a Wi-Fi may lead nowhere. */
async function hasOtherVersion() {
  const script = document.querySelector("script[type=module][src]");
  try {
    const answer = await fetch(location.pathname, {
      cache: "no-store",
      signal: AbortSignal.timeout(PATIENCE),
    });
    const html = await answer.text();
    // The login page of a Wi-Fi names no such script.
    return (
      answer.ok &&
      /<script type="module"[^>]* src=/.test(html) &&
      !html.includes(script!.getAttribute("src")!)
    );
  } catch {
    return false;
  }
}

/** `false`, too, without a memory: it might go on for ever. */
function mayReload() {
  try {
    const last = sessionStorage.getItem(RELOADED_KEY);
    if (last && Math.abs(Date.now() - Number(last)) < MINUTE) return false;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/**
 * `late` asks again every other second. Where the server has another version by now, and with it not that
 * file any more, only the page brings what is missing: it is loaded anew if nothing is lost by it.
 */
export function watchParts(options: {
  /** A part did not come. `isPressed`: for the first time since a press */
  onMissed: (miss: { isPressed: boolean; isNew: boolean }) => void;
  isAtRest: () => boolean;
  reload: () => void;
}) {
  const { onMissed, isAtRest, reload } = options;
  /** By what the browser says of them; WebKit says the same of all. */
  const known = new Set<string>();
  let isPressed = false;
  let isAsking = false;
  for (const press of ["pointerdown", "keydown"])
    addEventListener(press, () => (isPressed = true), { capture: true });

  addEventListener("vite:preloadError", async ({ payload: { message } }) => {
    onMissed({ isPressed, isNew: !known.has(message) });
    known.add(message);
    isPressed = false;
    if (isAsking || !isAtRest()) return;
    isAsking = true;
    if ((await hasOtherVersion()) && isAtRest() && mayReload()) reload();
    isAsking = false;
  });
}
