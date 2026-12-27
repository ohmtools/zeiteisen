import { Download } from "@lucide/solid";
import { For } from "solid-js";

import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button, buttonVariants } from "~/components/ui/button";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf({ ...data, ...common });

const FILE = "zeiteisen-generator.zip";
const STEPS = ["skillStepClaude", "skillStepOther", "skillStepChat"] as const;

/** Without `onClose` it is the popup of the app, with it one over another popup. */
export function SkillDialog(props: { isOpen: boolean; onClose?: () => void }) {
  const { open } = useApp();
  const close = () => (props.onClose ?? open.hide)();
  return (
    <PopupDialog
      open={props.isOpen}
      title={text("skillTitle")}
      description={text("skillText")}
      onCancel={close}
      footer={
        <>
          <Button variant="outline" onClick={close}>
            {text("close")}
          </Button>
          {/* From the app's root: a link opens the app on `/s/`. */}
          <a
            href={`${import.meta.env.BASE_URL}${FILE}`}
            download={FILE}
            class={buttonVariants()}
          >
            <Download />
            {text("skillDownload")}
          </a>
        </>
      }
    >
      <ol class="flex list-decimal flex-col gap-2 pl-5 text-sm">
        <For each={STEPS}>{(step) => <li>{text(step)}</li>}</For>
      </ol>
      <p class="text-xs text-muted-foreground">{text("skillCheck")}</p>
    </PopupDialog>
  );
}
