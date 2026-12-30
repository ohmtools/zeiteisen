import { Dynamic } from "@solidjs/web";
import { type Component, createEffect, onCleanup, Show } from "solid-js";

import { isEscape } from "~/components/notes/fields";
import { linkIn } from "~/components/start/follow-links";
import { late } from "~/lib/ohmtools/late";
import { useApp } from "~/state/app";
import { GRACE, missed, PATIENCE, sayMissed } from "~/state/missed";
import type { Popup, PopupKind, PopupOf } from "~/state/open";

/** `isOpen`: false while it moves out. It still shows what it showed, and a second press does nothing. */
export interface PopupProps<Kind extends PopupKind> {
  popup: PopupOf<Kind>;
  isOpen: boolean;
}

/** Closes what was asked for and did not load, and says so: the next press asks again, and nothing opens long after it. */
export function hideMissed(
  isMissing: () => boolean,
  hide: () => void = useApp().open.hide,
) {
  let isGivingUp = false;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(waiting);
    isGivingUp = false;
  };
  const giveUpAfter = (ms: number) => {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      hide();
      sayMissed(0);
    }, ms);
  };
  onCleanup(stop);
  createEffect(
    () => ({ missed: missed(), isMissing: isMissing() }),
    (now, before) => {
      if (!now.isMissing) return stop();
      if (!before?.isMissing) giveUpAfter(PATIENCE);
      if (!before || now.missed === before.missed || isGivingUp) return;
      isGivingUp = true;
      giveUpAfter(GRACE);
    },
  );
}

const isElsewhere = ({ type, target }: Event) =>
  type === "pointerdown" ||
  (target as Element).matches("input, textarea, [contenteditable]");

/** What was asked for and is still on its way can be called off as if it were open, or it would open later over something else. */
export function callOff(
  isAwaited: () => boolean,
  hide: () => void = useApp().open.hide,
  { isLeft = isElsewhere, escape = hide } = {},
) {
  createEffect(isAwaited, (isAwaited) => {
    if (!isAwaited) return;
    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    const leave = (event: Event) => isLeft(event) && hide();
    document.addEventListener("pointerdown", leave, options);
    document.addEventListener("focusin", leave, options);
    document.addEventListener(
      "keydown",
      (event) => {
        if (!isEscape(event)) return;
        event.preventDefault();
        event.stopPropagation();
        escape();
      },
      options,
    );
    return () => listening.abort();
  });
}

const dialog = late(() => import("~/components/ohmtools/popup-dialog-parts"));
const popover = late(() => import("~/components/ohmtools/popup-popover-parts"));
const question = late(
  () => import("~/components/ohmtools/popup-question-parts"),
);
/** What draws them, where that is not a dialog */
const FRAMES: { [Kind in PopupKind]?: () => object | undefined } = {
  profiles: popover,
  details: popover,
  allDay: popover,
  calendar: popover,
  notesLink: popover,
  notesClass: popover,
  notesNotice: popover,
  loadBackup: question,
};

const isWithoutFrame = (popup: Popup | undefined) =>
  popup !== undefined &&
  // What a link asks for comes as soon as it can: closed, it would be gone.
  !linkIn(popup) &&
  !(FRAMES[popup.kind] ?? dialog)();

/** The design's own late part of a popup may be the one that is missing: for all of them, once. */
export const hideFrameless = () => {
  const { popup } = useApp().open;
  hideMissed(() => isWithoutFrame(popup()));
  // The insert bar has its own way.
  callOff(
    () =>
      isWithoutFrame(popup()) &&
      !["notesLink", "notesClass"].includes(popup()!.kind),
  );
};

/** The popup of one kind: its code comes with the first press, and it is made anew for each opening. */
export function LatePopup<Kind extends PopupKind>(props: {
  kind: Kind;
  part: () => Component<PopupProps<Kind>> | undefined;
}) {
  const popup = useApp().open.popupOf(props.kind);
  const isMissing = () => popup.isOpen() && !props.part();
  hideMissed(isMissing);
  callOff(() => isMissing() && !linkIn(popup.last()));
  return (
    <Show when={popup.last()} keyed>
      {(opened) => (
        <Dynamic
          component={
            props.part() as Component<PopupProps<PopupKind>> | undefined
          }
          popup={opened as PopupOf<PopupKind>}
          isOpen={popup.isOpen() && popup.last() === opened}
        />
      )}
    </Show>
  );
}
