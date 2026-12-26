import { Download } from "@lucide/solid";
import { For } from "solid-js";

import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button, buttonVariants } from "~/components/ui/button";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf({ ...data, ...common });

const FILE = "zeiteisen-generator.zip";
const STEPS = ["skillStepClaude", "skillStepOther", "skillStepChat"] as const;

export function SkillDialog(props: PopupProps<"skill">) {
  const { open } = useApp();
  return (
    <PopupDialog
      open={props.isOpen}
      title={text("skillTitle")}
      description={text("skillText")}
      onCancel={open.hide}
      footer={
        <>
          <Button variant="outline" onClick={open.hide}>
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
