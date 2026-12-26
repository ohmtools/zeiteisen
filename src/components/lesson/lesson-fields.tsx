import { createMemo, createUniqueId, For, Show } from "solid-js";

import { Checkbox } from "~/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { KIND_NAMES } from "~/lib/grid/kinds";
import { kindsInOrder, programsFor } from "~/lib/lesson/form";
import {
  type Column,
  COLUMNS,
  type Kind,
  KINDS,
  type Rhythm,
  WEEKLY_RHYTHMS,
} from "~/lib/model/lesson";
import classes from "~/lib/texts/classes.json";
import details from "~/lib/texts/details.json";
import times from "~/lib/texts/time.json";
import timesLate from "~/lib/texts/time-late.json";
import { columnText } from "~/lib/time/labels";
import { rhythmText } from "~/lib/time/when";
import { useApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { DateList } from "./date-list";
import { Labelled, LabelledSelect, Problem } from "./labelled";
import type { Form } from "./lesson-form";
import { createOffers } from "./offers";
import { SlotFields } from "./slot-fields";
import { SuggestInput } from "./suggest-input";

const text = textsOf(classes);
const kindText = textsOf(details);
const timeText = textsOf({ ...times, ...timesLate });

const RHYTHMS: Rhythm[] = [...WEEKLY_RHYTHMS, "I"];
const rhythmName = (rhythm: Rhythm) =>
  rhythmText(rhythm, timeText) ??
  timeText(rhythm === "I" ? "repeatsOnDates" : "repeatsWeekly");

/** All that a class is made of */
export function LessonFields(props: { form: Form }) {
  const { profiles } = useApp();
  const { catalog } = useLater();
  const { fields, change, edited, problem } = props.form;
  const offers = createOffers({
    profiles: profiles.all,
    programs: catalog.degreePrograms,
    fields,
  });
  const programs = createMemo(() =>
    programsFor(
      catalog.degreePrograms().map(({ name }) => name),
      edited?.lesson.degreeProgram ?? "",
      language(),
    ),
  );
  const kindsLabel = createUniqueId();
  const kindsProblem = createUniqueId();
  return (
    <>
      <Labelled label={text("name")} problem={problem("name")}>
        <SuggestInput
          value={fields().name}
          onValueChange={(name) => change({ name })}
          suggestions={offers.names()}
        />
      </Labelled>
      <div class="flex flex-col gap-1">
        <LabelledSelect
          label={text("degreeProgram")}
          value={fields().degreeProgram}
          onValueChange={(name) => change({ degreeProgram: name })}
          options={[
            { value: "", label: text("noDegreeProgram") },
            ...programs().map((name) => ({ value: name, label: name })),
          ]}
        />
        <Problem>{problem("degreeProgram")}</Problem>
      </div>
      <div class="flex flex-col gap-1">
        <span id={kindsLabel} class="text-muted-foreground">
          {text("kinds")}
        </span>
        <ToggleGroup<Kind>
          aria-labelledby={kindsLabel}
          value={fields().kinds}
          onValueChange={(kinds) =>
            change({ kinds: kindsInOrder(edited?.lesson.kinds ?? [], kinds) })
          }
        >
          <For each={KINDS}>
            {(kind, i) => (
              <ToggleGroupItem
                value={kind}
                title={kind}
                aria-describedby={i() === 0 ? kindsProblem : undefined}
                data-refused={i() === 0 && problem("kinds") ? "" : undefined}
              >
                {kindText(KIND_NAMES[kind])}
              </ToggleGroupItem>
            )}
          </For>
        </ToggleGroup>
        <Problem id={kindsProblem}>{problem("kinds")}</Problem>
      </div>
      <Labelled label={text("group")} problem={problem("group")}>
        <SuggestInput
          value={fields().group}
          onValueChange={(group) => change({ group })}
          suggestions={offers.groups()}
          placeholder={text("groupExample")}
        />
      </Labelled>
      <div class="flex flex-col gap-4 compact:flex-row">
        <LabelledSelect
          label={text("repeats")}
          value={fields().rhythm}
          onValueChange={(rhythm) => change({ rhythm: rhythm as Rhythm })}
          options={RHYTHMS.map((rhythm) => ({
            value: rhythm,
            label: rhythmName(rhythm),
          }))}
          class="flex-1"
        />
        <Show when={fields().rhythm !== "I"}>
          <LabelledSelect
            label={text("day")}
            value={fields().column}
            onValueChange={(column) => change({ column: column as Column })}
            options={COLUMNS.map((column) => ({
              value: column,
              label: columnText(column, timeText),
            }))}
            class="compact:w-28"
          />
        </Show>
      </div>
      <Show
        when={fields().rhythm !== "I"}
        fallback={<DateList form={props.form} offers={offers} />}
      >
        <SlotFields
          form={props.form}
          offers={offers}
          name="weekly"
          slot={fields().weekly}
          onChange={(changes) =>
            change({ weekly: { ...fields().weekly, ...changes } })
          }
        />
      </Show>
      <Labelled label={text("note")} problem={problem("note")}>
        <Input
          value={fields().note}
          onValueChange={(note) => change({ note })}
        />
      </Labelled>
      <Field class="gap-1">
        <div class="flex items-center gap-2">
          <Checkbox
            checked={fields().isOnDemand}
            onCheckedChange={(checked) =>
              change({ isOnDemand: checked === true })
            }
          />
          <FieldLabel class="leading-5 font-normal">
            {text("onRequest")}
          </FieldLabel>
        </div>
        <FieldDescription class="pl-6 text-xs">
          {text("onRequestHint")}
        </FieldDescription>
      </Field>
    </>
  );
}
