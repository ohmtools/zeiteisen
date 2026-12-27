import type { ComponentProps, JSX } from "@solidjs/web";
import { createEffect, createUniqueId, omit } from "solid-js";

import { PopupSelect } from "~/components/ohmtools/popup-select";
import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Label } from "~/components/ui/label";
import { cn } from "~/lib/utils";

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

export function LabelledSelect(
  props: Omit<ComponentProps<typeof PopupSelect>, "title" | "id" | "class"> & {
    label: string;
    problem?: string | undefined;
    class?: string;
  },
) {
  const id = createUniqueId();
  const problemId = createUniqueId();
  let field!: HTMLDivElement;
  // The design's select takes no such attributes.
  createEffect(
    () => props.problem !== undefined,
    (isInvalid) => {
      const button = field.querySelector("[role=combobox]")!;
      if (!isInvalid) {
        button.removeAttribute("aria-invalid");
        button.removeAttribute("aria-describedby");
        return;
      }
      button.setAttribute("aria-invalid", "true");
      button.setAttribute("aria-describedby", problemId);
    },
  );
  return (
    <div
      ref={(element) => (field = element)}
      class={cn("flex min-w-0 flex-col gap-1", props.class)}
    >
      <Label for={id} class="leading-5 font-normal text-muted-foreground">
        {props.label}
      </Label>
      <PopupSelect
        {...omit(props, "label", "problem", "class")}
        id={id}
        title={props.label}
        class="aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40"
      />
      <Problem id={problemId}>{props.problem}</Problem>
    </div>
  );
}
