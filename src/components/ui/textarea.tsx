// ohmtools/design: solid/src/components/ui/textarea.tsx (copied by `ohmtools-design add`, do not edit)
import { type ComponentProps } from "@solidjs/web";
import * as TextareaPrimitive from "@ui-sdk/solid/textarea";

import { cn } from "~/lib/utils";

type TextareaProps = Omit<
  ComponentProps<typeof TextareaPrimitive.Textarea>,
  "class"
> & {
  class?: string;
};

const Textarea = (props: TextareaProps) => (
  <TextareaPrimitive.Textarea
    {...props}
    class={cn(
      "rounded-md border border-input bg-transparent px-2.5 py-2 text-base shadow-xs transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm short:pointer-coarse:text-base dark:bg-input/30 dark:aria-invalid:ring-destructive/40 flex min-h-16 w-full field-sizing-content outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
      props.class,
    )}
  />
);

export { Textarea, type TextareaProps };
