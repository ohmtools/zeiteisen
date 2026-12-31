import type { JSX } from "@solidjs/web";
import { createUniqueId } from "solid-js";

import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import common from "~/lib/texts/common.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(common);

/** A dialog of one form with "Abbrechen" and a main button */
export function FormDialog(props: {
  isOpen: boolean;
  title: string;
  description?: string | undefined;
  /** On the main button */
  confirm: string;
  isUsable: boolean;
  /** Only while it is open and usable. Closes the dialog itself if it could be done. */
  onConfirm: () => void;
  /** Before "Abbrechen" */
  beside?: JSX.Element;
  initialFocus?: () => HTMLElement | undefined;
  /** Of the form */
  class?: string;
  children: JSX.Element;
}) {
  const { open } = useApp();
  const formId = createUniqueId();
  return (
    <PopupDialog
      open={props.isOpen}
      title={props.title}
      {...(props.description && { description: props.description })}
      onCancel={open.hide}
      class="compact:auto-rows-auto"
      {...(props.initialFocus && { initialFocus: props.initialFocus })}
      footer={
        <>
          {props.beside}
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button type="submit" form={formId} disabled={!props.isUsable}>
            {props.confirm}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        novalidate
        class={props.class}
        onSubmit={(event) => {
          event.preventDefault();
          if (props.isOpen && props.isUsable) props.onConfirm();
        }}
      >
        {props.children}
      </form>
    </PopupDialog>
  );
}
