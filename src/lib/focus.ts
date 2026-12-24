import { bringIntoSight } from "@/lib/ohmtools/page-focus";

export function closingPopupMayMoveFocus(popup: HTMLElement | null): boolean {
  const active = document.activeElement;
  return active === null || active === document.body || popup?.contains(active) === true;
}

// Esc closes what has the focus: the popup over the panel comes before the panel.
export function popupOver(panel: HTMLElement): HTMLElement | null {
  const open = document.querySelectorAll<HTMLElement>("[role=dialog]:not([data-closed])");
  const last = [...open].at(-1);
  return last && !last.contains(panel) ? last : null;
}

// Also what lies around the panel: the design focuses its scroller, which names nothing.
function focusLost(panel: HTMLElement): boolean {
  const active = document.activeElement;
  if (active === null || active === document.body || active.contains(panel)) return true;
  const sheet = panel.closest("[role=dialog]");
  if (sheet === null) return false;
  return active.closest("[role=dialog], [role=alertdialog]") === null;
}

// The new focus then has to be in sight. After a press a list that scrolls to it only jumps.
const byKeyboard = () => document.activeElement?.matches(":focus-visible") === true;

function giveFocus(panel: HTMLElement, target: HTMLElement | null, scroll: boolean) {
  if (!target) return panel.focus({ preventScroll: true });
  target.focus({ preventScroll: !scroll });
  // A closing phone page may have given it the focus already, without scrolling.
  if (scroll) bringIntoSight(target);
}

// Focuses `target` once what held the focus is gone.
export function catchLostFocus(panel: () => HTMLElement | null, target: () => HTMLElement | null) {
  const until = performance.now() + 1000;
  const scroll = byKeyboard();
  const look = () => {
    const at = panel();
    if (!at || at.contains(document.activeElement)) return;
    if (focusLost(at)) giveFocus(at, target(), scroll);
    if (performance.now() < until) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// A dialog whose opener is gone gives the focus to whatever had it before. A frame later: what a
// phone's page covers is inert until the shell has rendered without it.
export function focusAfterDialog(
  panel: () => HTMLElement | null,
  target: () => HTMLElement | null,
) {
  requestAnimationFrame(() => {
    const at = panel();
    if (at) giveFocus(at, target(), byKeyboard());
  });
}
