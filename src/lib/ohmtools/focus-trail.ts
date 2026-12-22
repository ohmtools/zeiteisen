// ohmtools/design: shadcn/src/lib/ohmtools/focus-trail.ts (copied by `ohmtools-design add`, do not edit)
const LENGTH = 8;
const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]:not([aria-hidden])";
// A focus the app sets here could open a phone's keyboard.
const TYPED_INTO = "input, select, textarea, [contenteditable]";

let trail: HTMLElement[] = [];

export function followFocus(): () => void {
  document.addEventListener("focusin", remember, true);
  // Safari does not focus a button that is pressed.
  document.addEventListener("click", remember, true);
  return () => {
    document.removeEventListener("focusin", remember, true);
    document.removeEventListener("click", remember, true);
  };
}

function remember({ target }: Event) {
  const element = target instanceof Element && target.closest<HTMLElement>(FOCUSABLE);
  if (element) trail = [...trail.filter((one) => one !== element), element].slice(-LENGTH);
}

export function focusTrail(): readonly HTMLElement[] {
  return trail;
}

export function returnFocus(before: readonly HTMLElement[]) {
  const nothing = () => document.activeElement === null || document.activeElement === document.body;
  for (const element of [...before].reverse()) {
    if (!nothing()) return;
    if (!element.matches(TYPED_INTO)) element.focus({ preventScroll: true });
  }
}
