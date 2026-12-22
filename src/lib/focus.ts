export function closingPopupMayMoveFocus(popup: HTMLElement | null): boolean {
  const active = document.activeElement;
  return active === null || active === document.body || popup?.contains(active) === true;
}
