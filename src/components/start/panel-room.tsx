import { Portal } from "@solidjs/web";
import { createMemo, Show, useContext } from "solid-js";

import { ShellContext } from "~/components/ohmtools/shell-context";
import { createStep } from "~/lib/ohmtools/steps";
import { useApp } from "~/state/app";
import { PANEL_COLUMNS } from "~/state/open";

/** Beside the grid, the room of the panel that comes with `Later`: nothing moves then. */
export function PanelRoom() {
  const { open, later } = useApp();
  const shell = useContext(ShellContext);
  const step = createStep();
  const panel = createMemo(() =>
    step() === "wide" && !later() ? open.panels.open()[0] : undefined,
  );
  const column = () => PANEL_COLUMNS[panel() ?? "notes"];
  const { width } = shell.createColumn({
    shown: () => panel() !== undefined,
    storageKey: () => column().storageKey,
    range: () => column().width,
  });
  return (
    <Show when={panel() && shell.aside()}>
      {(aside) => (
        <Portal mount={aside()}>
          <div class="shrink-0 border-l" style={{ width: `${width()}px` }} />
        </Portal>
      )}
    </Show>
  );
}
