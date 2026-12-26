import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, createUniqueId, untrack } from "solid-js";

import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import common from "~/lib/texts/common.json";
import groups from "~/lib/texts/groups.json";
import type { Judged } from "~/lib/profiles/names";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

import { NameField } from "./name-field";

const text = textsOf({ ...groups, ...common });

/** Asks for a name. What was typed is gone once it is left. */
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
  const { open } = useApp();
  const formId = createUniqueId();
  let field: HTMLInputElement | undefined;
  const [typed, setTyped] = createSignal(untrack(() => props.name));
  // Once it is closed the new name is taken, by what has got it.
  const judged = createMemo<Judged>((left) =>
    left && !props.isOpen ? left : props.judge(typed()),
  );
  return (
    <PopupDialog
      open={props.isOpen}
      title={props.title}
      {...(props.description && { description: props.description })}
      onCancel={open.hide}
      initialFocus={() => field}
      footer={
        <>
          {props.beside}
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button type="submit" form={formId} disabled={!judged().isUsable}>
            {props.confirm}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        novalidate
        onSubmit={(event) => {
          event.preventDefault();
          const { name, isUsable } = judged();
          // The second press of a double one, while the dialog moves out
          if (props.isOpen && isUsable) props.onConfirm(name);
        }}
      >
        <NameField
          ref={(input) => void (field = input)}
          value={typed()}
          onInput={setTyped}
          message={judged().message}
        />
      </form>
    </PopupDialog>
  );
}
