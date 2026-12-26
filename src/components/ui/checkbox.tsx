// ohmtools/design: solid/src/components/ui/checkbox.tsx (copied by `ohmtools-design add`, do not edit)
// Inline SVG icons from Lucide (https://lucide.dev), ISC License, Copyright (c) Lucide Icons and Contributors.
import type { ComponentProps } from "@solidjs/web";
import * as CheckboxPrimitive from "@ui-sdk/solid/checkbox";
import { omit } from "solid-js";

import { cn } from "~/lib/utils";
type CheckboxProps = Omit<
  ComponentProps<typeof CheckboxPrimitive.Checkbox>,
  "class"
> & {
  class?: string;
};
const Checkbox = (props: CheckboxProps) => {
  const rest = omit(props, "class", "children");
  return (
    <CheckboxPrimitive.Checkbox
      {...rest}
      class={cn(
        "flex size-4 items-center justify-center rounded-[4px] border border-foreground/50 shadow-xs transition-shadow group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:border-foreground/50 focus-visible:border-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary dark:data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground dark:data-indeterminate:bg-primary group/checkbox peer relative shrink-0 outline-none after:absolute after:-inset-x-3 after:-inset-y-2 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        props.class,
      )}
    >
      <CheckboxPrimitive.CheckboxIndicator class="transition-none [&>svg]:size-3.5">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M20 6 9 17l-5-5"
            class="group-data-indeterminate/checkbox:hidden"
          />
          <path d="M5 12h14" class="group-data-checked/checkbox:hidden" />
        </svg>
      </CheckboxPrimitive.CheckboxIndicator>
    </CheckboxPrimitive.Checkbox>
  );
};
export { Checkbox, type CheckboxProps };
