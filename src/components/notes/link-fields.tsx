import { createSignal, onSettled, untrack } from "solid-js";

import { Button } from "~/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { addressIn, webLink } from "~/lib/notes/insert";
import notes from "~/lib/texts/notes.json";
import { textsOf } from "~/state/language";
import { focusFirst, isEnter } from "./fields";
import type { Writer } from "./writer";

const text = textsOf(notes);
const LABEL = "font-normal text-muted-foreground";
const FIELD = "narrow:h-11 pointer-coarse:h-11";

export function LinkFields(props: { writer: Writer }) {
  let wordsField!: HTMLInputElement;
  let addressField!: HTMLInputElement;
  const [words, setWords] = createSignal(untrack(props.writer.markedWords));
  const [address, setAddress] = createSignal("");
  /** What was typed as somebody left the field or tried it: it is no address. */
  const [refused, setRefused] = createSignal<string>();
  const isRefused = () => refused() === address();

  onSettled(() => focusFirst(words() ? addressField : wordsField));

  const check = () => {
    const found = addressIn(address());
    if (!found) setRefused(address());
    return found;
  };
  const insert = () => {
    const found = check();
    if (found) props.writer.insert(webLink(found, words()));
    else addressField.focus();
  };
  const onEnter = (act: () => void) => (event: KeyboardEvent) => {
    if (!isEnter(event)) return;
    event.preventDefault();
    act();
  };
  return (
    <div class="flex flex-col gap-4 short:gap-2">
      <Field class="gap-1">
        <FieldLabel class={LABEL}>{text("linkWords")}</FieldLabel>
        <Input
          ref={(field) => (wordsField = field)}
          value={words()}
          onValueChange={(value) => setWords(value)}
          onKeyDown={onEnter(() => addressField.focus())}
          enterkeyhint="next"
          autocomplete="off"
          class={FIELD}
        />
        <FieldDescription class="text-xs">
          {text("linkWordsHint")}
        </FieldDescription>
      </Field>
      <Field class="gap-1" invalid={isRefused()}>
        <FieldLabel class={LABEL}>{text("linkAddress")}</FieldLabel>
        <Input
          ref={(field) => (addressField = field)}
          value={address()}
          onValueChange={(value) => setAddress(value)}
          onBlur={() => address() && check()}
          onKeyDown={onEnter(insert)}
          inputmode="url"
          enterkeyhint="done"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          placeholder="https://"
          class={FIELD}
        />
        <FieldError class="text-xs">
          {isRefused() && text("linkAddressInvalid")}
        </FieldError>
      </Field>
      <Button
        class={[
          "self-end narrow:h-11 pointer-coarse:h-11",
          { "short:-mt-6": isRefused() },
        ]}
        disabled={isRefused()}
        onClick={insert}
      >
        {text("insert")}
      </Button>
    </div>
  );
}
