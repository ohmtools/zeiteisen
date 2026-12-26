import { createSignal, Show } from "solid-js";

import { DeleteParts } from "~/components/settings/delete-parts";
import { Button } from "~/components/ui/button";
import type { Part } from "~/lib/backup/parts";
import { saveFile } from "~/lib/export/save-file";
import { takeWaiting } from "~/lib/ohmtools/updates";
import data from "~/lib/texts/data.json";
import start from "~/lib/texts/start-late.json";
import { brokenBackup, remove } from "~/state/backup";
import { textsOf } from "~/state/language";

const text = textsOf(start);
const dataText = textsOf(data);

/** Lets a waiting version in, or the broken one would start again. */
export async function reload() {
  const { serviceWorker } = navigator;
  const registration = await serviceWorker
    ?.getRegistration()
    .catch(() => undefined);
  await takeWaiting(registration, () => location.reload());
}

/** To get the data out of an app that does not start, and what breaks it away */
export function CrashTools() {
  const [isDeleting, setDeleting] = createSignal(false);
  const [chosen, setChosen] = createSignal<ReadonlySet<Part>>(new Set<Part>());
  const [isRefused, setRefused] = createSignal(false);
  const deleteChosen = async () => setRefused(!(await remove(chosen())));
  return (
    <>
      <p class="text-sm text-muted-foreground">{text("crashedHelp")}</p>
      <div class="flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={() => saveFile(brokenBackup())}>
          {dataText("saveBackup")}
        </Button>
        <Button
          variant="outline"
          aria-expanded={isDeleting() ? "true" : "false"}
          onClick={() => setDeleting((is) => !is)}
        >
          {dataText("deleteData")}
        </Button>
      </div>
      <Show when={isDeleting()}>
        <div class="flex w-full flex-col gap-3 text-left">
          <DeleteParts
            chosen={chosen()}
            onChange={(next) => setChosen(() => next)}
          />
          <Button
            variant="destructive"
            disabled={!chosen().size}
            onClick={deleteChosen}
          >
            {dataText("deleteConfirm")}
          </Button>
          <Show when={isRefused()}>
            <p role="alert" class="text-sm text-destructive">
              {dataText("deleteRefused")}
            </p>
          </Show>
        </div>
      </Show>
    </>
  );
}
