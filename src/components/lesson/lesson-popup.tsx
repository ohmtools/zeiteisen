import { createMemo, Show } from "solid-js";

import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { PopupQuestion } from "~/components/ohmtools/popup-question";
import { Button } from "~/components/ui/button";
import { changed } from "~/lib/profiles/held";
import { emptyTimetable, timetablesAdded } from "~/lib/profiles/steps";
import { timetableIn } from "~/lib/profiles/timetables";
import classes from "~/lib/texts/classes.json";
import common from "~/lib/texts/common.json";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import type { PopupOf } from "~/state/open";
import { LessonDialog } from "./lesson-dialog";

const text = textsOf({ ...classes, ...common });
const sayGroups = textsOf(groups);

type Opened = PopupOf<"lesson">;

/**
 * Writes a class. A change ends the updates of a timetable from the catalog, so that is asked before the form,
 * never after something is written.
 */
export function LessonPopup() {
  const { open, profiles } = useApp();
  const popup = open.popupOf("lesson");
  const isOfCatalog = ({ about: { profile, timetable } }: Opened) => {
    const now = profiles.all().find(({ name }) => name === profile);
    return !!now && timetableIn(now, timetable)?.origin.kind === "catalog";
  };
  /** The one whose form was opened last, also while that moves out */
  const written = createMemo<Opened | undefined>((before) => {
    const now = popup.isOpen() ? popup.last() : undefined;
    return now && (now === before || now.isAgreed || !isOfCatalog(now))
      ? now
      : before;
  });
  const isWritten = () => popup.isOpen() && popup.last() === written();
  const isAsked = () => popup.isOpen() && popup.last() !== written();
  const isNew = () => popup.last()?.about.entry === undefined;
  const names = () => ({
    timetable: popup.last()?.about.timetable ?? "",
    profile: popup.last()?.about.profile ?? "",
  });

  const once = (press: () => void) => () => isAsked() && press();
  const agree = once(() => open.show({ ...popup.last()!, isAgreed: true }));
  const addToEmpty = once(() => {
    const { about, onStored } = popup.last()!;
    const done = profiles.apply(
      changed(
        about.profile,
        timetablesAdded([emptyTimetable(sayGroups("newTimetableName"))]),
      ),
    );
    if (!done) return open.hide();
    const { timetables } = done.after.profiles.find(
      ({ name }) => name === about.profile,
    )!;
    open.show({
      kind: "lesson",
      about: { ...about, timetable: timetables.at(-1)!.name },
      onStored,
    });
  });

  return (
    <>
      <PopupQuestion
        open={isAsked() && !isNew()}
        title={text("askEditTitle", names())}
        description={text("askEditText", names())}
        action={text("edit")}
        onAction={agree}
        cancel={text("cancel")}
        onCancel={open.hide}
        class="wrap-anywhere"
      />
      <PopupDialog
        open={isAsked() && isNew()}
        title={text("askAddTitle", names())}
        description={text("askAddText", names())}
        onCancel={open.hide}
        class="wrap-anywhere"
      >
        <div class="flex flex-col gap-2 narrow:*:min-h-11">
          <Button onClick={addToEmpty}>{text("addToEmptyTimetable")}</Button>
          <Button variant="secondary" onClick={agree}>
            {text("addAnyway", names())}
          </Button>
          <Button variant="ghost" onClick={open.hide}>
            {text("cancel")}
          </Button>
        </div>
      </PopupDialog>
      <Show when={written()} keyed>
        {(one) => <LessonDialog popup={one} isOpen={isWritten()} />}
      </Show>
    </>
  );
}
