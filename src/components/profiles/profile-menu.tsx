import { For } from "solid-js";

import { PopupPopover } from "~/components/ohmtools/popup-popover";
import { Button } from "~/components/ui/button";
import { useApp } from "~/state/app";

/** Stand-in until *groups* writes it: hangs at the button in the header */
export function ProfileMenu() {
  const { open, profiles } = useApp();
  const menu = open.popupOf("profiles");
  return (
    <PopupPopover
      open={menu.isOpen()}
      onOpenChange={(isOpen) => !isOpen && open.hide()}
      anchor={menu.last()?.anchor}
      align="start"
      title="Profile"
    >
      <For each={profiles.all()}>
        {({ name }) => (
          <Button
            variant="ghost"
            class="justify-start"
            onClick={() => {
              profiles.choose(name);
              open.hide();
            }}
          >
            {name}
          </Button>
        )}
      </For>
    </PopupPopover>
  );
}
