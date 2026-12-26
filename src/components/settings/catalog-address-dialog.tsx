import { createSignal, createUniqueId } from "solid-js";

import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { ownAddress, typedAddress } from "~/lib/catalog/addresses";
import { toast } from "~/lib/ohmtools/toasts";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import { useApp } from "~/state/app";
import { appCatalog } from "~/state/catalog";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { ownAddressOf } from "~/state/own-address";

const text = textsOf({ ...data, ...common });

export function CatalogAddressDialog(props: PopupProps<"catalogAddress">) {
  const { open } = useApp();
  const { catalog } = useLater();
  const formId = createUniqueId();
  let field: HTMLInputElement | undefined;
  const inUse = () => ownAddressOf(catalog);
  const [typed, setTyped] = createSignal(() => inUse() ?? "");
  /** `null`: the app's catalog; `undefined`: no address that will do */
  const address = () => {
    const text = typed().trim();
    return text ? typedAddress(text) : null;
  };
  const store = (url: string | null) => {
    const next = ownAddress(url, appCatalog());
    open.hide();
    if (next !== inUse() && catalog.change({ url: next }).isStored)
      toast.success(text("catalogAddressSaved"));
  };
  return (
    <PopupDialog
      open={props.isOpen}
      title={text("catalogAddressTitle")}
      description={text("catalogAddressText")}
      onCancel={open.hide}
      initialFocus={() => field}
      footer={
        <>
          <Button
            variant="ghost"
            class="compact:mr-auto"
            disabled={inUse() === null}
            onClick={() => store(null)}
          >
            {text("catalogAddressDefault")}
          </Button>
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={address() === undefined}
          >
            {text("save")}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        novalidate
        onSubmit={(event) => {
          event.preventDefault();
          const url = address();
          if (props.isOpen && url !== undefined) store(url);
        }}
      >
        <Field class="gap-1.5" invalid={address() === undefined}>
          <FieldLabel>{text("catalogAddressLabel")}</FieldLabel>
          <Input
            ref={(input) => (field = input)}
            type="url"
            autocomplete="off"
            placeholder={appCatalog()}
            value={typed()}
            onValueChange={setTyped}
          />
          <FieldError role="alert" class="text-xs">
            {text("catalogAddressInvalid")}
          </FieldError>
        </Field>
      </form>
    </PopupDialog>
  );
}
