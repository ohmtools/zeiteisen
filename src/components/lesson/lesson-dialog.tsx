import { Trash2, TriangleAlert } from "@lucide/solid";
import { createMemo, createUniqueId, flush, Show } from "solid-js";

import { closePopup } from "~/components/closing";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import {
  type Found,
  lessonAdded,
  lessonEdited,
  lessonRemoved,
  timetableIn,
  timetableRestored,
} from "~/lib/lesson/changes";
import type { Timetable } from "~/lib/model/profile";
import { toast } from "~/lib/ohmtools/toasts";
import { changed } from "~/lib/profiles/held";
import classes from "~/lib/texts/classes.json";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import type { PopupOf } from "~/state/open";
import { LessonFields } from "./lesson-fields";
import { keepPlace } from "./keep-place";
import { createLessonForm } from "./lesson-form";
import { LONG } from "./long";

const text = textsOf(classes);
const undoText = textsOf(groups);

/** The form, made anew for each opening. `isOpen`: false while it moves out */
export function LessonDialog(props: {
  popup: PopupOf<"lesson">;
  isOpen: boolean;
}) {
  const { open, profiles } = useApp();
  const { notes } = useLater();
  const { about, onStored } = props.popup;
  const { profile, timetable: name, entry } = about;
  const found: Found | undefined = entry && { timetable: name, entry };

  // Once it is closed it keeps what it showed: what was stored would be "there already".
  const timetable = createMemo<Timetable | undefined>((before) => {
    const now = profiles.all().find((one) => one.name === profile);
    return props.isOpen ? now && timetableIn(now, name) : before;
  });
  const form = createLessonForm({
    lessons: () => timetable()?.entries.map(({ lesson }) => lesson) ?? [],
    edited: entry,
  });
  const formId = createUniqueId();
  let shown: HTMLFormElement | undefined;
  keepPlace(() => shown);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const { lesson } = form.check();
    if (!lesson) {
      form.refuse();
      flush();
      const [first] = (
        event.currentTarget as HTMLFormElement
      ).querySelectorAll<HTMLElement>("[aria-invalid=true], [data-refused]");
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: "center" });
      return;
    }
    const done = profiles.apply(
      changed(
        profile,
        found ? lessonEdited(found, lesson) : lessonAdded(name, lesson),
      ),
    );
    if (!done || !found) return open.hide();
    const { place } = found.entry;
    closePopup(open, () => onStored?.({ timetable: name, place }));
    notes.follow(done.before.profiles, profile);
  };

  const remove = (found: Found) => {
    const done = profiles.apply(changed(profile, lessonRemoved(found)));
    if (!done) return open.hide();
    closePopup(open, () => onStored?.());
    const [before, after] = [done.before, done.after].map(({ profiles }) =>
      timetableIn(
        profiles.find((one) => one.name === profile)!,
        name,
      )!,
    );
    toast(text("classDeleted", { timetable: name }), {
      description: notes.lostSince(done.before.profiles),
      duration: LONG,
      action: {
        label: undoText("undo"),
        onAction: () => {
          if (!profiles.changeIn(profile, timetableRestored(before, after)))
            toast(undoText("undoRefused"));
        },
      },
    });
  };

  return (
    <PopupDialog
      open={props.isOpen}
      title={text(entry ? "editTitle" : "addTitle")}
      description={text("changesApplyTo", { timetable: name })}
      onCancel={open.hide}
      page
      class="wrap-anywhere compact:grid-rows-[auto_minmax(0,1fr)_auto] compact:overflow-hidden"
      footer={
        <>
          <Show when={found}>
            {(found) => (
              <Button
                variant="ghost"
                class="text-destructive hover:text-destructive compact:mr-auto"
                onClick={() => remove(found())}
              >
                <Trash2 />
                {text("deleteClass")}
              </Button>
            )}
          </Show>
          <Button variant="outline" onClick={open.hide}>
            {text("cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={form.check().isUnchanged || form.check().isThere}
          >
            {text(entry ? "save" : "add")}
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-4 compact:min-h-0">
        <form
          ref={(form) => (shown = form)}
          id={formId}
          novalidate
          onSubmit={submit}
          class="relative flex flex-col gap-4 compact:-mx-4 compact:-my-1 compact:overflow-y-auto compact:px-4 compact:py-1"
        >
          <LessonFields form={form} />
        </form>
        <Show when={timetable()?.origin.kind === "catalog"}>
          <p class="flex gap-1.5 text-xs text-muted-foreground">
            <TriangleAlert class="mt-px size-3.5 shrink-0" />
            {text("endsUpdatesHint", { timetable: name })}
          </p>
        </Show>
        <Show when={form.check().isThere}>
          <p role="alert" class="flex gap-1.5 text-xs text-destructive">
            <TriangleAlert class="mt-px size-3.5 shrink-0" />
            {text("alreadyThere")}
          </p>
        </Show>
      </div>
    </PopupDialog>
  );
}
