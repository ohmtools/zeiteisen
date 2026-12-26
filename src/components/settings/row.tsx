import { Dynamic, type JSX } from "@solidjs/web";
import { type Component, omit, Show } from "solid-js";

import { Button, type ButtonProps } from "~/components/ui/button";
import { cn } from "~/lib/utils";

/** What can be done in a section: its icon stands flush with the text around it. */
export const Row = (
  props: Omit<ButtonProps, "children" | "style" | "variant" | "size"> & {
    icon: Component;
    label: string;
    /** What is set now, at the right end */
    note?: JSX.Element;
  },
) => (
  <Button
    variant="ghost"
    {...omit(props, "icon", "label", "note", "class")}
    class={cn("-mx-2.5 max-w-none justify-start px-2.5", props.class)}
  >
    <Dynamic component={props.icon} />
    <span class="truncate">{props.label}</span>
    <Show when={props.note}>
      <span class="ml-auto shrink-0 pl-4 text-xs font-normal text-muted-foreground">
        {props.note}
      </span>
    </Show>
  </Button>
);
