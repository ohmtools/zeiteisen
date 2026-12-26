import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";

import { Button, type ButtonProps } from "~/components/ui/button";

/** An icon among many: the browser's own tooltip, the design's would cost a popup for each */
export function SmallButton(
  props: Omit<ButtonProps, "aria-label" | "title" | "size"> & {
    name: string;
    children: JSX.Element;
  },
) {
  return (
    <Button
      variant="ghost"
      {...omit(props, "name")}
      size="icon-sm"
      aria-label={props.name}
      title={props.name}
    />
  );
}
