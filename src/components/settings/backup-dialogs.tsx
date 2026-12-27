import { LoaderCircle, Save } from "@lucide/solid";
import { createSignal, Show } from "solid-js";

import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { PopupQuestion } from "~/components/ohmtools/popup-question";
import { Button } from "~/components/ui/button";
import type { Part } from "~/lib/backup/parts";
import { saveFile } from "~/lib/export/save-file";
import { toast } from "~/lib/ohmtools/toasts";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import startLate from "~/lib/texts/start-late.json";
import { useApp } from "~/state/app";
import { heldBackup, remove, restore } from "~/state/backup";
import { textsOf } from "~/state/language";

import { DeleteParts } from "./delete-parts";

const text = textsOf({ ...data, ...common, ...startLate });

/** For a slow line: mostly the new page is there before it. */
const sayStartsAnew = () =>
  setTimeout(() => toast(text("startsAnew"), { duration: 30_000 }), 500);

const SaveFirst = () => (
  <Button
    variant="outline"
    class="compact:justify-self-start"
    onClick={() => saveFile(heldBackup())}
  >
    <Save />
    {text("saveBackupFirst")}
  </Button>
);

export function LoadBackupQuestion(props: PopupProps<"loadBackup">) {
  const { open, profiles } = useApp();
  const load = () => {
    if (!props.isOpen) return;
    open.hide();
    if (restore(props.popup.backup)) sayStartsAnew();
    else toast.error(text("loadBackupRefused"));
  };
  return (
    <PopupQuestion
      open={props.isOpen}
      title={text("loadBackupTitle")}
      description={text("loadBackupText", {
        current: profiles.all().length,
        count: props.popup.backup.profiles.length,
      })}
      action={text("loadBackupConfirm")}
      onAction={load}
      cancel={text("cancel")}
      onCancel={open.hide}
      destructive
    >
      <SaveFirst />
    </PopupQuestion>
  );
}

export function DeleteDataDialog(props: PopupProps<"deleteData">) {
  const { open } = useApp();
  const [chosen, setChosen] = createSignal<ReadonlySet<Part>>(new Set<Part>());
  const [isBusy, setBusy] = createSignal(false);
  const confirm = async () => {
    setBusy(true);
    const result = await remove(chosen());
    if (result === "done") return sayStartsAnew();
    setBusy(false);
    if (result === "noServer") toast.error(text("deleteNoServer"));
    if (result === "refused") toast.error(text("deleteRefused"));
    if (result === "unstored") {
      open.hide();
      toast.error(text("changeNotStored"));
    }
  };
  return (
    <PopupDialog
      open={props.isOpen}
      title={text("deleteDataTitle")}
      description={text("deleteDataText")}
      onCancel={open.hide}
      footer={
        <>
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={chosen().size === 0}
            aria-busy={isBusy() ? "true" : undefined}
            onClick={() => void confirm()}
          >
            <Show when={isBusy()}>
              <LoaderCircle class="animate-spin motion-reduce:animate-none" />
            </Show>
            {text("deleteConfirm")}
          </Button>
        </>
      }
    >
      <DeleteParts
        chosen={chosen()}
        onChange={(next) => setChosen(() => next)}
      />
      <SaveFirst />
    </PopupDialog>
  );
}
