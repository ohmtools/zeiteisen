import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  flush,
  onCleanup,
  onSettled,
  Show,
  untrack,
} from "solid-js";

import { closePopup } from "~/components/closing";
import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { NameField } from "~/components/profiles/name-field";
import { Button } from "~/components/ui/button";
import { numbered } from "~/lib/model/naming";
import type { Timetable } from "~/lib/model/profile";
import { toast } from "~/lib/ohmtools/toasts";
import {
  type Added,
  type Choice,
  choicesOf,
  contentOf,
  isBlocked,
  isHeld,
  namesOf,
  pickedOf,
  withPicked,
} from "~/lib/picker/choices";
import { statusOf } from "~/lib/picker/rows";
import { takenFrom } from "~/lib/picker/taken";
import { emptyProfile } from "~/lib/profiles/held";
import { type Judged, judged } from "~/lib/profiles/names";
import { created, timetablesAdded } from "~/lib/profiles/steps";
import common from "~/lib/texts/common.json";
import groups from "~/lib/texts/groups.json";
import header from "~/lib/texts/header.json";
import model from "~/lib/texts/model.json";
import { useApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";

import { AddHere } from "./add-here";
import { CatalogNotice } from "./catalog-notice";
import { ChoiceList } from "./choice-list";

const text = textsOf({ ...groups, ...header, ...common });
const sayGroups = textsOf(groups);
const sayModel = textsOf(model);

/** Timetables for a new profile or, with `about`, for one there is */
export function PickerDialog(props: PopupProps<"picker">) {
  const { open, profiles } = useApp();
  const { catalog } = useLater();
  const formId = createUniqueId();
  let isGone = false;
  onCleanup(() => (isGone = true));
  /** After something that took a while: this opening, and not another one */
  const isStillOpen = () => !isGone && props.isOpen;

  const [added, setAdded] = createSignal<Added[]>([]);
  const [picked, setPicked] = createSignal<string[]>([]);
  const [isBusy, setBusy] = createSignal(false);

  const target = () => props.popup.about?.profile;
  const names = () => profiles.all().map(({ name }) => name);
  const [typed, setTyped] = createSignal(
    untrack(() => numbered(text("defaultProfileName"), names())),
  );
  const newName = createMemo<Judged>((left) =>
    left && !props.isOpen
      ? left
      : judged(typed(), names(), sayModel, { taken: text("profileNameTaken") }),
  );

  const isOffline = () => !catalog.isOnline() && !catalog.isIgnored();
  onSettled(() => catalog.ask());
  let isWarned = false;
  createEffect(
    () => ({
      isOffline: props.isOpen && isOffline(),
      warning: text("offlineWarning"),
    }),
    ({ isOffline, warning }) => {
      if (isOffline && !isWarned) toast.warning(warning);
      isWarned ||= isOffline;
    },
  );

  const choices = createMemo<Choice[]>((left = []) =>
    props.isOpen
      ? choicesOf({
          added: added(),
          index: isOffline() ? null : catalog.index(),
          profiles: profiles.all().filter(({ name }) => name !== target()),
        })
      : left,
  );
  const present = createMemo<Timetable[]>((left = []) =>
    props.isOpen
      ? (profiles.all().find(({ name }) => name === target())?.timetables ?? [])
      : left,
  );
  const held = createMemo(() => present().map(contentOf));
  const picking = () => ({
    choices: choices(),
    held: held(),
    picked: picked(),
  });
  const chosen = createMemo(() => pickedOf(picking()));
  const futureNames = createMemo(() => {
    const names = namesOf(
      chosen(),
      present().map(({ name }) => name),
      text("newTimetableName"),
    );
    return new Map(chosen().map(({ id }, i) => [id, names[i]]));
  });

  const add = (more: Added[]) => {
    setAdded((now) => [...now, ...more]);
    flush();
    let next = picked();
    for (const { id } of more)
      next = withPicked(id, { ...picking(), picked: next });
    setPicked(next);
  };

  async function confirm() {
    const wanted = chosen();
    setBusy(true);
    const { timetables: taken, failed } = await takenFrom(
      wanted,
      catalog.lessonsOf,
      text("newTimetableName"),
    );
    if (!isStillOpen()) return;
    setBusy(false);
    for (const file of failed)
      toast.error(text("catalogFileNotLoaded", { file }));
    // Another tab may have added the same meanwhile.
    const timetables = taken.filter((one) => {
      const hash = contentOf(one);
      return hash === null || !held().includes(hash);
    });
    const count = timetables.length;
    if (failed.length > 0 && count === 0) return;
    // Refused, because another tab was faster: the dialog has followed it.
    const isNothingNew = count === 0 && target() !== undefined;
    if (!isNothingNew && !store(timetables)) return;
    closePopup(open, () => props.popup.onStored?.());
    if (count > 0) toast.success(text("timetablesAdded", { count }));
  }

  function store(timetables: Timetable[]) {
    const add = timetablesAdded(timetables);
    const profile = target();
    return profile === undefined
      ? profiles.apply(created(add(emptyProfile(newName().name))))
      : profiles.changeIn(profile, add);
  }

  const isReady = () =>
    !isBusy() &&
    (target() === undefined ? newName().isUsable : chosen().length > 0);

  return (
    <PopupDialog
      open={props.isOpen}
      page
      class="compact:w-xl"
      title={text(target() === undefined ? "newProfile" : "addTimetables")}
      description={text(
        target() === undefined ? "pickerNewText" : "pickerAddText",
      )}
      onCancel={open.hide}
      footer={
        <>
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button type="submit" form={formId} disabled={!isReady()}>
            {text(target() === undefined ? "createProfile" : "add")}
          </Button>
        </>
      }
    >
      <div
        aria-busy={isBusy() ? "true" : undefined}
        class="relative flex flex-col gap-4 compact:-mx-6 compact:-my-1 compact:min-h-24 compact:overflow-y-auto compact:px-6 compact:py-1"
      >
        {/* Around the name alone: Enter in the search adds nothing. */}
        <form
          id={formId}
          novalidate
          class="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (props.isOpen && isReady()) void confirm();
          }}
        >
          <Show when={target() === undefined}>
            <NameField
              value={typed()}
              onInput={setTyped}
              message={newName().message}
              isReadonly={isBusy()}
            />
          </Show>
        </form>
        <CatalogNotice isOffline={isOffline()} />
        <ChoiceList
          choices={choices()}
          isPicked={({ id }) => futureNames().has(id)}
          isDisabled={(choice) => isBusy() || isBlocked(choice, picking())}
          status={(choice) =>
            statusOf(
              choice,
              {
                isHeld: isHeld(choice, picking()),
                name: futureNames().get(choice.id),
              },
              sayGroups,
              language(),
            )
          }
          onSwitch={(id, isOn) =>
            setPicked((now) =>
              isOn
                ? withPicked(id, { ...picking(), picked: now })
                : now.filter((one) => one !== id),
            )
          }
        />
        <AddHere isDisabled={isBusy()} isStillOpen={isStillOpen} onAdd={add} />
      </div>
    </PopupDialog>
  );
}
