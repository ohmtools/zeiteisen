import { LoaderCircle } from "@lucide/solid";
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
    /** What it does is under way. */
    isBusy?: boolean;
  },
) => (
  <Button
    variant="ghost"
    aria-busy={props.isBusy ? "true" : undefined}
    aria-disabled={props.isBusy ? "true" : undefined}
    {...omit(props, "icon", "label", "note", "isBusy", "class")}
    class={cn("-mx-2.5 max-w-none justify-start px-2.5", props.class)}
  >
    <Show when={props.isBusy} fallback={<Dynamic component={props.icon} />}>
      <LoaderCircle class="animate-spin motion-reduce:animate-none" />
    </Show>
    <span class="flex min-w-0 flex-1 flex-wrap items-center gap-x-4">
      <span class="min-w-0 text-left wrap-anywhere">{props.label}</span>
      <Show when={props.note}>
        <span class="ml-auto text-xs font-normal text-muted-foreground">
          {props.note}
        </span>
      </Show>
    </span>
  </Button>
);
