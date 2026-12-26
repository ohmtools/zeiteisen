import { Copy } from "@lucide/solid";
import { createSignal, flush, onSettled } from "solid-js";

import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { dataLines } from "~/lib/debug/data-lines";
import { partsOfPage } from "~/lib/debug/page-parts";
import { reportOf } from "~/lib/debug/report";
import { copyText } from "~/lib/export/copy-text";
import { backupIn } from "~/lib/files/backup";
import { toast } from "~/lib/ohmtools/toasts";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import { useApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { ownAddressOf } from "~/state/own-address";
import { heldText } from "~/state/stored";

import { version } from "../../../package.json";

const text = textsOf({ ...data, ...common });

export function DebugDialog(props: PopupProps<"debugInfo">) {
  const { open } = useApp();
  const { catalog } = useLater();
  let field!: HTMLTextAreaElement;
  const [report, setReport] = createSignal<string>();
  onSettled(() => {
    const parts = partsOfPage({
      version,
      language: language(),
      data: () =>
        dataLines(backupIn(heldText), catalog.copies(), ownAddressOf(catalog)),
    });
    void reportOf(parts).then((report) => {
      setReport(report);
      flush();
      if (document.activeElement === field) field.select();
    });
  });
  const copy = async (report: string) => {
    if (await copyText(report)) toast.success(text("debugCopied"));
    else toast.error(text("debugNotCopied"));
  };
  return (
    <PopupDialog
      open={props.isOpen}
      title={text("debugTitle")}
      description={text("debugText")}
      onCancel={open.hide}
      class="compact:w-xl"
      footer={
        <>
          <Button variant="outline" onClick={open.hide}>
            {text("close")}
          </Button>
          <Button
            disabled={report() === undefined}
            onClick={() => void copy(report()!)}
          >
            <Copy />
            {text("copy")}
          </Button>
        </>
      }
    >
      <Textarea
        ref={(element) => (field = element)}
        aria-label={text("debugTitle")}
        readonly
        spellcheck={false}
        class="field-sizing-fixed h-72 resize-none font-mono md:text-xs"
        value={report() ?? text("debugLoading")}
        onFocus={() => field.select()}
      />
    </PopupDialog>
  );
}
