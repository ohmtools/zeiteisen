// ohmtools/design: solid/src/components/ui/textarea.tsx (copied by `ohmtools-design add`, do not edit)
import { type ComponentProps } from "@solidjs/web";
import * as TextareaPrimitive from "@ui-sdk/solid/textarea";

import { cn } from "~/lib/utils";
import { TYPED_LOOK } from "~/components/ui/field-look";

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
      TYPED_LOOK,
      "flex min-h-16 field-sizing-content py-2",
      props.class,
    )}
  />
);

export { Textarea, type TextareaProps };
