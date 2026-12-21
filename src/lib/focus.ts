// Whether a closing popup may move the focus: it still holds it, or nothing
// does. Anything else took it meanwhile (a dialog the popup opened, the field
// or button pressed outside) and keeps it.
export function focusIsFree(popup: HTMLElement | null): boolean {
  const active = document.activeElement;
  return active === null || active === document.body || popup?.contains(active) === true;
}
