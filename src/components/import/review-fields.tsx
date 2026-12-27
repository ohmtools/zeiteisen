import { CircleAlert, CloudDownload, Upload, User } from "@lucide/solid";
import { Dynamic } from "@solidjs/web";
import { For, Show } from "solid-js";

import { refuseFile } from "~/components/refuse-file";
import { TipButton } from "~/components/tip-button";
import { Checkbox } from "~/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { readTimetable } from "~/lib/files/own-files";
import { pickFiles } from "~/lib/import/pick-files";
import type { Row } from "~/lib/import/rows";
import { toast } from "~/lib/ohmtools/toasts";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import groups from "~/lib/texts/groups.json";
import { textsOf } from "~/state/language";

import type { Review } from "./review";

const text = textsOf({ ...data, ...common });
const sayGroups = textsOf(groups);

const SOURCES = {
  here: { icon: User, text: "importFoundHere" },
  catalog: { icon: CloudDownload, text: "importFoundInCatalog" },
  loading: { icon: CloudDownload, text: "catalogLoading" },
  missing: { icon: CircleAlert, text: "importMissing" },
} as const;

/** More than any link of the app names. One made to do harm may name thousands, which would stop the browser. */
const MOST_ROWS = 200;

const textOf = ({ source, found }: Row) =>
  text(SOURCES[source].text, { name: found?.name ?? "" });

export function ReviewFields(props: {
  review: Review;
  isOpen: boolean;
  /** What was pressed counts: neither the name nor a box can be changed then. */
  isImporting: boolean;
  nameField: (input: HTMLInputElement) => void;
}) {
  const { review } = props;
  const upload = async () => {
    const files = await pickFiles(".timetable", { several: true });
    if (!props.isOpen) return;
    for (const file of files) {
      const read = readTimetable(
        file.name,
        file.text,
        sayGroups("newTimetableName"),
      );
      if ("refusal" in read) refuseFile(file.name, read.refusal);
      else if (!review.add(read.value))
        toast.warning(text("importNotInLink", { name: read.value.name }), {
          description: text("importNotInLinkHint"),
        });
    }
  };
  return (
    <>
      <Field
        class="gap-1.5"
        invalid={review.judgedName().message !== undefined}
      >
        <FieldLabel>{sayGroups("name")}</FieldLabel>
        <Input
          ref={(input) => props.nameField(input)}
          autocomplete="off"
          readonly={props.isImporting}
          value={review.name()}
          onValueChange={review.setName}
        />
        <FieldError class="text-xs">{review.judgedName().message}</FieldError>
      </Field>
      <div class="flex flex-col gap-1.5">
        <div class="flex min-h-8 flex-wrap items-center gap-2">
          <p class="flex-1 basis-32 text-sm font-medium">
            {text("importTimetables")}
          </p>
          {/* One button in both looks, so that it keeps the focus. */}
          <TipButton
            variant="outline"
            size={review.isMissing() ? "sm" : "icon-sm"}
            tip={text("importUpload")}
            aria-label={text("importUpload")}
            onClick={() => void upload()}
          >
            <Upload />
            <Show when={review.isMissing()}>{text("importUpload")}</Show>
          </TipButton>
        </div>
        <ul class="flex flex-col divide-y rounded-lg border">
          <For each={review.rows().slice(0, MOST_ROWS)} keyed={false}>
            {(row, place) => (
              <li>
                <label class="flex items-start gap-3 px-3 py-2.5 text-sm">
                  <Checkbox
                    class="mt-0.5"
                    checked={row().isTicked}
                    disabled={!row().found || props.isImporting}
                    onCheckedChange={(isWanted) =>
                      review.choose(place, isWanted === true)
                    }
                  />
                  <span
                    class={[
                      "flex min-w-0 flex-1 items-start gap-1.5",
                      { "text-muted-foreground": !row().found },
                    ]}
                  >
                    <Dynamic
                      component={SOURCES[row().source].icon}
                      class="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                    <span class="min-w-0 wrap-anywhere">{textOf(row())}</span>
                  </span>
                </label>
              </li>
            )}
          </For>
          <Show when={review.rows().length > MOST_ROWS}>
            <li class="px-3 py-2.5 text-sm text-muted-foreground">
              {text("importMore", { count: review.rows().length - MOST_ROWS })}
            </li>
          </Show>
        </ul>
        <Show when={review.isMissing()}>
          <p class="text-xs text-muted-foreground">
            {text("importMissingHint")}
          </p>
        </Show>
      </div>
    </>
  );
}
