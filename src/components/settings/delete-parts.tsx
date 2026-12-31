import { createEffect, For, Show } from "solid-js";

import { Checkbox } from "~/components/ui/checkbox";
import { type Part, PARTS } from "~/lib/backup/parts";
import data from "~/lib/texts/data.json";
import { textsOf } from "~/state/language";
import { createOnline } from "~/state/online";

const text = textsOf(data);

const TEXTS = {
  profiles: { name: "deleteProfiles", text: "deleteProfilesText" },
  notes: { name: "deleteNotes", text: "deleteNotesText" },
  files: { name: "deleteFiles", text: "deleteFilesText" },
  catalogCopies: {
    name: "deleteCatalogCopies",
    text: "deleteCatalogCopiesText",
  },
  settings: { name: "deleteSettings", text: "deleteSettingsText" },
  appFiles: { name: "deleteAppFiles", text: "deleteAppFilesText" },
} as const;

/** What of this device is to be deleted. It also stands on the page of an app that cannot start: no state of it. */
export function DeleteParts(props: {
  chosen: ReadonlySet<Part>;
  onChange: (chosen: ReadonlySet<Part>) => void;
}) {
  const isOnline = createOnline();
  const isLocked = (part: Part) => part === "appFiles" && !isOnline();
  const changed = (part: Part, isChosen: boolean) =>
    new Set(
      PARTS.filter((one) => (one === part ? isChosen : props.chosen.has(one))),
    );
  createEffect(
    () =>
      props.chosen.has("appFiles") && isLocked("appFiles")
        ? changed("appFiles", false)
        : undefined,
    (left) => {
      if (left) props.onChange(left);
    },
  );
  return (
    <>
      <ul class="min-h-48 shrink divide-y overflow-y-auto">
        <For each={PARTS}>
          {(part) => (
            <li>
              <label class="flex items-start gap-3 py-2 text-sm">
                <Checkbox
                  class="mt-0.5"
                  checked={props.chosen.has(part)}
                  disabled={isLocked(part)}
                  onCheckedChange={(isChosen) =>
                    props.onChange(changed(part, isChosen === true))
                  }
                />
                <span class="min-w-0">
                  <span class="block font-medium">
                    {text(TEXTS[part].name)}
                  </span>
                  <span class="block text-muted-foreground">
                    {text(TEXTS[part].text)}
                  </span>
                  <Show when={isLocked(part)}>
                    <span class="block text-warning">
                      {text("deleteAppFilesOffline")}
                    </span>
                  </Show>
                </span>
              </label>
            </li>
          )}
        </For>
      </ul>
      <Show when={PARTS.every((part) => props.chosen.has(part))}>
        <p class="text-sm">{text("deleteEverythingText")}</p>
      </Show>
    </>
  );
}
