/** What went wrong since the page started, `at` in ms since 1970 */
interface Mistake {
  at: number;
  message: string;
}

/** One time the app came to the front again, in ms */
interface Return {
  at: number;
  hiddenFor: number;
  /** From then on */
  nextFrame?: number;
}

const MOST = 20;
const mistakes: Mistake[] = [];
const returns: Return[] = [];

function keep<T>(list: T[], one: T) {
  list.push(one);
  if (list.length > MOST) list.shift();
}

/** For the debug info. Once, as early as can be */
export function watch() {
  const note = (message: string) => keep(mistakes, { at: Date.now(), message });
  addEventListener("error", ({ message }) => note(message));
  addEventListener("unhandledrejection", ({ reason }) => note(String(reason)));

  let hiddenAt: number | undefined;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else if (hiddenAt !== undefined) {
      const at = Date.now();
      const back: Return = { at, hiddenFor: at - hiddenAt };
      keep(returns, back);
      requestAnimationFrame(() => (back.nextFrame = Date.now() - at));
    }
  });
}

/** The last ones, oldest first */
export const watched = () => ({ mistakes, returns });
