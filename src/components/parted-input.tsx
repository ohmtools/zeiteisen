import type { ComponentProps } from "@solidjs/web";
import { createEffect, omit } from "solid-js";

import { Input } from "~/components/ui/input";

/**
 * The browser's field for a day or a time. Half typed it says `""`, and with that written back it would lose what
 * is typed: so only a value that differs is written.
 */
export function PartedInput(
  props: Omit<ComponentProps<typeof Input>, "type" | "value" | "ref"> & {
    type: "date" | "time";
    value: string;
  },
) {
  let input: HTMLInputElement | undefined;
  createEffect(
    () => props.value,
    (value) => {
      if (input && input.value !== value) input.value = value;
    },
  );
  return <Input ref={(one) => (input = one)} {...omit(props, "value")} />;
}
