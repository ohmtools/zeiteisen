import type { JSX } from "@solidjs/web";
import { createSignal, untrack } from "solid-js";

import { whileOpen } from "~/components/closing";
import { FormDialog } from "~/components/form-dialog";
import type { Judged } from "~/lib/profiles/names";

import { NameField } from "./name-field";

export function NameDialog(props: {
  isOpen: boolean;
  title: string;
  description?: string;
  /** At first */
  name: string;
  judge: (typed: string) => Judged;
  confirm: string;
  /** Closes the dialog itself if it could be done */
  onConfirm: (name: string) => void;
  /** Before "Abbrechen" */
  beside?: JSX.Element;
}) {
  let field: HTMLInputElement | undefined;
  const [typed, setTyped] = createSignal(untrack(() => props.name));
  const judged = whileOpen(props, () => props.judge(typed()));
  return (
    <FormDialog
      isOpen={props.isOpen}
      title={props.title}
      description={props.description}
      confirm={props.confirm}
      isUsable={judged().isUsable}
      onConfirm={() => props.onConfirm(judged().name)}
      beside={props.beside}
      initialFocus={() => field}
    >
      <NameField
        ref={(input) => void (field = input)}
        value={typed()}
        onInput={setTyped}
        message={judged().message}
      />
    </FormDialog>
  );
}
