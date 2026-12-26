import type { ComponentProps, JSX } from "@solidjs/web";
import { createUniqueId, omit } from "solid-js";

import { PopupSelect } from "~/components/ohmtools/popup-select";
import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Label } from "~/components/ui/label";
import { cn } from "~/lib/utils";

/** A field of the form with its name above and what is wrong with it below */
export const Labelled = (props: {
  label: string;
  problem?: string | undefined;
  /** What is wrong stands elsewhere. */
  isInvalid?: boolean;
  class?: string;
  children: JSX.Element;
}) => (
  <Field
    invalid={props.isInvalid ?? props.problem !== undefined}
    class={cn("min-w-0 gap-1", props.class)}
  >
    <FieldLabel class="leading-5 font-normal text-muted-foreground">
      {props.label}
    </FieldLabel>
    {props.children}
    <FieldError class="text-xs">{props.problem}</FieldError>
  </Field>
);

/** What is wrong with several controls, or with one that is no field: they name it as their description. */
export const Problem = (props: {
  id?: string;
  children: string | undefined;
}) => (
  <p id={props.id} class="text-xs text-destructive empty:hidden">
    {props.children}
  </p>
);

/** The same around a list of values */
export function LabelledSelect(
  props: Omit<ComponentProps<typeof PopupSelect>, "title" | "id" | "class"> & {
    label: string;
    class?: string;
  },
) {
  const id = createUniqueId();
  return (
    <div class={cn("flex min-w-0 flex-col gap-1", props.class)}>
      <Label for={id} class="leading-5 font-normal text-muted-foreground">
        {props.label}
      </Label>
      <PopupSelect
        {...omit(props, "label", "class")}
        id={id}
        title={props.label}
      />
    </div>
  );
}
