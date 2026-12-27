import { Trash2 } from "@lucide/solid";
import { createEffect, createMemo, createSignal, For } from "solid-js";

import { whileOpen } from "~/components/closing";
import { FormDialog } from "~/components/form-dialog";
import type { PopupProps } from "~/components/late-popup";
import { IconButton } from "~/components/ohmtools/icon-button";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { degreeProgramsIn } from "~/lib/catalog/entries";
import { degreeProgramNames } from "~/lib/files/degree-names";
import type { DegreeProgram } from "~/lib/model/degree-programs";
import { toast } from "~/lib/ohmtools/toasts";
import common from "~/lib/texts/common.json";
import data from "~/lib/texts/data.json";
import model from "~/lib/texts/model.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { OFFERED_FOR, undoAction } from "~/state/undo";

const text = textsOf({ ...data, ...common });
const sayModel = textsOf(model);

const nameOf = ({ name }: { name: string }) => name;

export function DegreeProgramNamesDialog(
  props: PopupProps<"degreeProgramNames">,
) {
  const { open } = useApp();
  const { catalog, ownFiles } = useLater();
  const { files } = props.popup;
  let first: HTMLInputElement | undefined;
  const [typed, setTyped] = createSignal(files.map(nameOf));
  // While it moves out, the loaded ones are the user's own already.
  const names = whileOpen(props, () =>
    degreeProgramNames(
      typed(),
      {
        own: ownFiles.degreePrograms().map(nameOf),
        catalog: degreeProgramsIn(catalog.index()).map(nameOf),
      },
      sayModel,
    ),
  );
  const areFine = () => names().every(({ name, problem }) => name && !problem);
  const load = () => {
    const loaded = files.map(({ modules }, i): DegreeProgram => ({
      name: names()[i].name,
      modules,
    }));
    open.hide();
    if (ownFiles.addDegreePrograms(loaded))
      toast.success(text("degreeProgramsLoaded", { count: loaded.length }), {
        description: text("degreeProgramsPrecedence"),
      });
  };
  return (
    <FormDialog
      isOpen={props.isOpen}
      title={text("degreeProgramNamesTitle")}
      description={text("degreeProgramNamesText")}
      confirm={text("load")}
      isUsable={areFine()}
      onConfirm={load}
      initialFocus={() => first}
      class="-m-1 flex max-h-80 min-h-17 flex-col gap-4 overflow-y-auto p-1"
    >
      <For each={files}>
        {(file, i) => {
          const place = files.indexOf(file);
          const judged = () => names()[i()];
          return (
            <Field class="gap-1.5" invalid={judged().problem !== undefined}>
              <FieldLabel>{text("nameOfFile", { file: file.name })}</FieldLabel>
              <Input
                ref={(input) => {
                  if (!place) first = input;
                }}
                autocomplete="off"
                placeholder={text("degreeProgramNameExample")}
                value={typed()[i()]}
                onValueChange={(name) =>
                  setTyped((typed) => typed.with(place, name))
                }
              />
              <FieldDescription class="text-xs empty:hidden">
                {hintOn(judged())}
              </FieldDescription>
              <FieldError class="text-xs">{judged().problem}</FieldError>
            </Field>
          );
        }}
      </For>
    </FormDialog>
  );
}

/** What a loaded one takes the place of */
function hintOn({
  name,
  problem,
  replaces,
}: ReturnType<typeof degreeProgramNames>[number]) {
  if (problem || !replaces) return undefined;
  return replaces === "own"
    ? sayModel("replacesOwnDegreeProgram")
    : sayModel("replacesDegreeProgramOfCatalog", { name });
}

export function OwnDegreeProgramsDialog(
  props: PopupProps<"ownDegreePrograms">,
) {
  const { open } = useApp();
  const { catalog, ownFiles } = useLater();
  const shown = createMemo<DegreeProgram[]>((before = []) => {
    const now = ownFiles.degreePrograms();
    return now.length ? now : before;
  });
  const isEmptied = createMemo(
    () => props.isOpen && ownFiles.degreePrograms().length === 0,
  );
  // Another tab may remove the last one, too.
  createEffect(isEmptied, (isEmptied) => {
    if (isEmptied) open.hide();
  });
  const take = (gone: DegreeProgram[], title: string) => {
    const before = ownFiles.degreePrograms();
    if (!ownFiles.removeDegreePrograms(gone)) return;
    toast.success(title, {
      duration: OFFERED_FOR,
      action: undoAction(() => ownFiles.returnDegreePrograms(gone, before)),
    });
  };
  const removeAll = () => {
    if (!props.isOpen) return;
    const said = catalog.isIgnored()
      ? "degreeProgramsRemovedIgnored"
      : "degreeProgramsRemoved";
    take(ownFiles.degreePrograms(), text(said));
  };
  const remove = (name: string) => {
    const programs = ownFiles.degreePrograms();
    if (programs.length === 1) return removeAll();
    const gone = programs.filter((one) => one.name === name);
    take(gone, text("degreeProgramRemoved", { file: name }));
  };
  return (
    <PopupDialog
      open={props.isOpen}
      title={text("ownDegreePrograms")}
      description={text("ownDegreeProgramsText")}
      onCancel={open.hide}
      footer={
        <>
          <Button
            variant="ghost"
            class="text-destructive hover:text-destructive compact:mr-auto"
            onClick={removeAll}
          >
            <Trash2 />
            {text("removeAll")}
          </Button>
          <Button variant="outline" onClick={open.hide}>
            {text("close")}
          </Button>
        </>
      }
    >
      <ul class="max-h-72 min-h-14 shrink-0 divide-y overflow-y-auto">
        <For each={shown()}>
          {({ name, modules }) => (
            <li class="flex items-center gap-3 py-2">
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium">{name}</p>
                <p class="text-xs text-muted-foreground">
                  {text("subjectCount", { count: modules.length })}
                </p>
              </div>
              <IconButton
                variant="ghost"
                name={text("removeFile", { file: name })}
                onClick={() => remove(name)}
              >
                <Trash2 />
              </IconButton>
            </li>
          )}
        </For>
      </ul>
    </PopupDialog>
  );
}
