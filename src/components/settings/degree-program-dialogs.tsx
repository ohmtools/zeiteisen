import { Trash2 } from "@lucide/solid";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
} from "solid-js";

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

const text = textsOf({ ...data, ...common });
const sayModel = textsOf(model);

const nameOf = ({ name }: { name: string }) => name;

/** The name that classes use for a degree program, asked for each file */
export function DegreeProgramNamesDialog(
  props: PopupProps<"degreeProgramNames">,
) {
  const { open } = useApp();
  const { catalog, ownFiles } = useLater();
  const formId = createUniqueId();
  const { files } = props.popup;
  let first: HTMLInputElement | undefined;
  const [typed, setTyped] = createSignal(files.map(nameOf));
  const names = createMemo(() =>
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
  const load = (event: SubmitEvent) => {
    event.preventDefault();
    if (!props.isOpen || !areFine()) return;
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
    <PopupDialog
      open={props.isOpen}
      title={text("degreeProgramNamesTitle")}
      description={text("degreeProgramNamesText")}
      onCancel={open.hide}
      initialFocus={() => first}
      footer={
        <>
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button type="submit" form={formId} disabled={!areFine()}>
            {text("load")}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        novalidate
        onSubmit={load}
        class="-m-1 flex max-h-80 flex-col gap-4 overflow-y-auto p-1"
      >
        <For each={files}>
          {(file, i) => {
            const place = files.indexOf(file);
            const judged = () => names()[i()];
            return (
              <Field class="gap-1.5" invalid={judged().problem !== undefined}>
                <FieldLabel>
                  {text("nameOfFile", { file: file.name })}
                </FieldLabel>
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
                <FieldError role="alert" class="text-xs">
                  {judged().problem}
                </FieldError>
              </Field>
            );
          }}
        </For>
      </form>
    </PopupDialog>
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

/** The user's own, to be removed at once */
export function OwnDegreeProgramsDialog(
  props: PopupProps<"ownDegreePrograms">,
) {
  const { open } = useApp();
  const { ownFiles } = useLater();
  /** The last ones stay to be seen while the dialog moves out. */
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
  const removeAll = () => {
    // The second press of a double one, while the dialog moves out
    if (!props.isOpen) return;
    if (ownFiles.removeDegreePrograms())
      toast.success(text("degreeProgramsRemoved"));
  };
  const remove = (name: string) => {
    if (ownFiles.degreePrograms().length === 1) return removeAll();
    if (ownFiles.removeDegreeProgram(name))
      toast.success(text("degreeProgramRemoved", { file: name }));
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
      <ul class="max-h-72 divide-y overflow-y-auto">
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
