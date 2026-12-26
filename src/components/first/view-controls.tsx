import { type JSX, Portal } from "@solidjs/web";
import { Show, useContext } from "solid-js";

import { ShellContext } from "~/components/ohmtools/shell-context";

/** The design's, from a file that does not bring its tabs along, 34 kB for the first load */
export function ViewControls(props: { children: JSX.Element }) {
  const { views } = useContext(ShellContext);
  return (
    <Show when={views()}>
      {(host) => <Portal mount={host()}>{props.children}</Portal>}
    </Show>
  );
}
