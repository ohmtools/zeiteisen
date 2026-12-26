import { Dynamic } from "@solidjs/web";
import { type Component, createEffect, Show } from "solid-js";

import { useApp } from "~/state/app";
import { missed } from "~/state/missed";
import type { PopupKind, PopupOf } from "~/state/open";

/** `isOpen`: false while it moves out */
export interface PopupProps<Kind extends PopupKind> {
  popup: PopupOf<Kind>;
  isOpen: boolean;
}

/** The popup of one kind: its code comes with the first press, and it is made anew for each opening. */
export function LatePopup<Kind extends PopupKind>(props: {
  kind: Kind;
  part: () => Component<PopupProps<Kind>> | undefined;
}) {
  const { popupOf, hide } = useApp().open;
  const popup = popupOf(props.kind);
  // `App` says so. The next press asks again, and nothing opens long after it.
  const isMissing = () => popup.isOpen() && !props.part();
  createEffect(
    () => ({ missed: missed(), isMissing: isMissing() }),
    (now, before) => {
      if (before && now.missed !== before.missed && now.isMissing) hide();
    },
  );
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
