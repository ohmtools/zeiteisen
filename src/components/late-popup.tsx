import { Dynamic } from "@solidjs/web";
import { type Component, createEffect, Show } from "solid-js";

import { useApp } from "~/state/app";
import { missed, sayMissed } from "~/state/missed";
import type { PopupKind, PopupOf } from "~/state/open";

/** `isOpen`: false while it moves out. It still shows what it showed, and a second press does nothing. */
export interface PopupProps<Kind extends PopupKind> {
  popup: PopupOf<Kind>;
  isOpen: boolean;
}

/** Closes what was asked for and did not load, and says so: the next press asks again, and nothing opens long after it. */
export function hideMissed(isMissing: () => boolean) {
  const { hide } = useApp().open;
  createEffect(
    () => ({ missed: missed(), isMissing: isMissing() }),
    (now, before) => {
      if (!before || now.missed === before.missed || !now.isMissing) return;
      sayMissed();
      hide();
    },
  );
}

/** The popup of one kind: its code comes with the first press, and it is made anew for each opening. */
export function LatePopup<Kind extends PopupKind>(props: {
  kind: Kind;
  part: () => Component<PopupProps<Kind>> | undefined;
}) {
  const popup = useApp().open.popupOf(props.kind);
  hideMissed(() => popup.isOpen() && !props.part());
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
