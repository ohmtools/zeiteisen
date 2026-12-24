export function closingPopupMayMoveFocus(popup: HTMLElement | null): boolean {
  const active = document.activeElement;
  return active === null || active === document.body || popup?.contains(active) === true;
}

// Also what lies around the panel: the design focuses its scroller, which names nothing.
function focusLost(panel: HTMLElement): boolean {
  const active = document.activeElement;
  if (active === null || active === document.body || active.contains(panel)) return true;
  const sheet = panel.closest("[role=dialog]");
  if (sheet === null) return false;
  return active.closest("[role=dialog], [role=alertdialog]") === null;
}

// Focuses `target` once what held the focus is gone.
export function catchLostFocus(panel: () => HTMLElement | null, target: () => HTMLElement | null) {
  const until = performance.now() + 1000;
  const look = () => {
    const at = panel();
    if (!at || at.contains(document.activeElement)) return;
    if (focusLost(at)) {
      const next = target();
      (next ?? at).focus({ preventScroll: next === null });
    }
    if (performance.now() < until) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// A dialog whose opener is gone gives the focus to whatever had it before. A frame later: what a
// phone's page covers is inert until the shell has rendered without it.
export function focusAfterDialog(target: () => HTMLElement | null) {
  requestAnimationFrame(() => target()?.focus());
}
