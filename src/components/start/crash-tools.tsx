import { createSignal, Show } from "solid-js";

import { DeleteParts } from "~/components/settings/delete-parts";
import { Button } from "~/components/ui/button";
import type { Part } from "~/lib/backup/parts";
import { saveFile } from "~/lib/export/save-file";
import data from "~/lib/texts/data.json";
import start from "~/lib/texts/start-late.json";
import { brokenBackup, remove } from "~/state/backup";
import { textsOf } from "~/state/language";

const text = textsOf(start);
const sayData = textsOf(data);

/** To get the data out of an app that does not start, and what breaks it away */
export function CrashTools() {
  const [isDeleting, setDeleting] = createSignal(false);
  const [chosen, setChosen] = createSignal<ReadonlySet<Part>>(new Set<Part>());
  const [result, setResult] =
    createSignal<Awaited<ReturnType<typeof remove>>>();
  const deleteChosen = async () => void setResult(await remove(chosen()));
  return (
    <>
      <p class="text-sm text-muted-foreground">{text("crashedHelp")}</p>
      <div class="flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={() => saveFile(brokenBackup())}>
          {sayData("saveBackup")}
        </Button>
        <Button
          variant="outline"
          aria-expanded={isDeleting() ? "true" : "false"}
          onClick={() => setDeleting((is) => !is)}
        >
          {sayData("deleteData")}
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
            {sayData("deleteConfirm")}
          </Button>
          <Show when={result() !== undefined && result() !== "done"}>
            <p role="alert" class="text-sm text-destructive">
              {result() === "refused"
                ? sayData("deleteRefused")
                : text("changeNotStored")}
            </p>
          </Show>
        </div>
      </Show>
    </>
  );
}
