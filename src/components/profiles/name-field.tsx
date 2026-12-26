import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import groups from "~/lib/texts/groups.json";
import { textsOf } from "~/state/language";

const text = textsOf(groups);

export const NameField = (props: {
  value: string;
  onInput: (value: string) => void;
  message: string | undefined;
  /** While it loads: it keeps the focus. */
  isReadonly?: boolean;
  ref?: (input: HTMLInputElement) => void;
}) => (
  <Field invalid={props.message !== undefined} class="gap-1.5">
    <FieldLabel>{text("name")}</FieldLabel>
    <Input
      ref={props.ref}
      autocomplete="off"
      readonly={props.isReadonly}
      value={props.value}
      onValueChange={props.onInput}
    />
    <FieldError role="alert">{props.message}</FieldError>
  </Field>
);
