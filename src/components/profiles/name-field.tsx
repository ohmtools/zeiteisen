import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import groups from "~/lib/texts/groups.json";
import { textsOf } from "~/state/language";

const text = textsOf(groups);

/** "Name", with what is wrong with it below */
export const NameField = (props: {
  value: string;
  onInput: (value: string) => void;
  message: string | undefined;
  ref?: (input: HTMLInputElement) => void;
}) => (
  <Field invalid={props.message !== undefined} class="gap-1.5">
    <FieldLabel>{text("name")}</FieldLabel>
    <Input
      ref={props.ref}
      autocomplete="off"
      value={props.value}
      onValueChange={props.onInput}
    />
    <FieldError role="alert">{props.message}</FieldError>
  </Field>
);
