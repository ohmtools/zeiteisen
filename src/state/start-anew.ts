/** In ms. A reload may end without a new page: the browser's button for it, a connection that is lost */
const AGAIN = 30_000;

/** From now on nothing can be used, not even by a key, until the returned function is called. */
export function holdStill(): () => void {
  const focused = document.activeElement;
  const held = new AbortController();
  document.body.inert = true;
  for (const type of ["keydown", "keyup"])
    addEventListener(type, (event) => event.stopImmediatePropagation(), {
      capture: true,
      signal: held.signal,
    });
  return () => {
    held.abort();
    document.body.inert = false;
    if (focused instanceof HTMLElement && focused !== document.activeElement)
      focused.focus({ preventScroll: true });
  };
}

/** The page comes anew, however often it takes. Who calls it holds the old one still. */
export function startAnew() {
  setInterval(() => location.reload(), AGAIN);
  location.reload();
}
