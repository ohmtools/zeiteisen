import { createSignal, untrack } from "solid-js";

import { FormDialog } from "~/components/form-dialog";
import type { PopupProps } from "~/components/late-popup";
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

const text = textsOf({ ...data, ...common });

export function CatalogAddressDialog(props: PopupProps<"catalogAddress">) {
  const { open } = useApp();
  const { catalog } = useLater();
  let field: HTMLInputElement | undefined;
  const inUse = () => catalog.ownAddress();
  const [typed, setTyped] = createSignal(untrack(inUse) ?? "");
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
    <FormDialog
      isOpen={props.isOpen}
      title={text("catalogAddressTitle")}
      description={text("catalogAddressText")}
      confirm={text("save")}
      isUsable={address() !== undefined}
      onConfirm={() => store(address() ?? null)}
      beside={
        <Button
          variant="ghost"
          class="compact:mr-auto"
          disabled={inUse() === null}
          onClick={() => store(null)}
        >
          {text("catalogAddressDefault")}
        </Button>
      }
      initialFocus={() => field}
    >
      <Field class="gap-1.5" invalid={address() === undefined}>
        <FieldLabel>{text("catalogAddressLabel")}</FieldLabel>
        <Input
          ref={(input) => (field = input)}
          // With `type="url"` the browser keeps a space at the end to itself, and it would be lost while typing.
          inputmode="url"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          placeholder={appCatalog()}
          value={typed()}
          onValueChange={setTyped}
        />
        <FieldError class="text-xs">{text("catalogAddressInvalid")}</FieldError>
      </Field>
    </FormDialog>
  );
}
