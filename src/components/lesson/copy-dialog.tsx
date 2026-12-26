import { FilePlus } from "@lucide/solid";
import { createMemo, createSignal, For } from "solid-js";

import type { PopupProps } from "~/components/late-popup";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { PopupQuestion } from "~/components/ohmtools/popup-question";
import { Button } from "~/components/ui/button";
import { isStillThere } from "~/lib/about";
import { lessonAdded } from "~/lib/lesson/changes";
import { byName } from "~/lib/model/naming";
import type { Timetable } from "~/lib/model/profile";
import { labelOf } from "~/lib/notes/link";
import { toast } from "~/lib/ohmtools/toasts";
import { changed } from "~/lib/profiles/held";
import { emptyTimetable, timetablesAdded } from "~/lib/profiles/steps";
import { timetableIn } from "~/lib/profiles/timetables";
import classes from "~/lib/texts/classes.json";
import common from "~/lib/texts/common.json";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { OFFERED_FOR } from "~/state/undo";

const text = textsOf({ ...classes, ...common });
const sayGroups = textsOf(groups);

/** Asks in which timetable the copy of a class goes, and copies it with one press. */
export function CopyDialog(props: PopupProps<"copy">) {
  const { open, profiles } = useApp();
  const { profile, entry } = props.popup.about;
  const { lesson } = entry;
  /** By name; while it moves out, those of before */
  const timetables = createMemo<Timetable[]>((before = []) => {
    if (!props.isOpen) return before;
    return (
      profiles
        .all()
        .find(({ name }) => name === profile)
        ?.timetables.toSorted((a, b) => byName(a.name, b.name)) ?? []
    );
  });

  /** One from the catalog, which would get no more updates */
  const [asked, setAsked] = createSignal<string>();
  const lastAsked = createMemo<string>((before = "") => asked() ?? before);

  /** Without a name: into a new one */
  const copy = (into?: string) => {
    setAsked(undefined);
    open.hide();
    const done = profiles.apply(
      changed(
        profile,
        into === undefined
          ? timetablesAdded([
              {
                ...emptyTimetable(sayGroups("newTimetableName")),
                entries: [{ lesson, isOn: true }],
              },
            ])
          : lessonAdded(into, lesson),
      ),
    );
    const now = done?.after.profiles.find(({ name }) => name === profile);
    if (!now) return;
    const { name, entries } =
      into === undefined ? now.timetables.at(-1)! : timetableIn(now, into)!;
    const about = {
      profile,
      timetable: name,
      entry: { place: entries.length - 1, lesson },
      isChange: true as const,
    };
    toast(text("classCopied", { timetable: name }), {
      duration: OFFERED_FOR,
      action: {
        label: text("edit"),
        // Two equal blocks cannot be told apart, so this opens the copy or nothing.
        onAction: () =>
          isStillThere(about, profiles.all()) &&
          open.show({ kind: "lesson", about }),
      },
    });
  };
  /** The second press of two comes while it closes. */
  const once = (press: () => void) => () => props.isOpen && press();

  return (
    <PopupDialog
      open={props.isOpen}
      title={text("copyTitle")}
      description={text("copyText", { subject: labelOf(lesson) })}
      onCancel={open.hide}
      class="wrap-anywhere"
      footer={
        <Button variant="outline" onClick={open.hide}>
          {text("cancel")}
        </Button>
      }
    >
      <div class="-m-1 flex max-h-80 flex-col gap-1 overflow-y-auto p-1">
        <For each={timetables()} keyed={({ name }) => name}>
          {(timetable) => {
            const isOfCatalog = () => timetable().origin.kind === "catalog";
            return (
              <Button
                variant="ghost"
                class="min-h-11 flex-col items-start gap-0 text-left"
                onClick={once(() => {
                  const { name } = timetable();
                  if (isOfCatalog()) setAsked(name);
                  else copy(name);
                })}
              >
                <span class="max-w-full truncate">{timetable().name}</span>
                <span class="max-w-full truncate text-xs font-normal text-muted-foreground">
                  {text(isOfCatalog() ? "copyToCatalog" : "copyToOwn")}
                </span>
              </Button>
            );
          }}
        </For>
        <Button
          variant="ghost"
          class="min-h-11 justify-start"
          onClick={once(copy)}
        >
          <FilePlus />
          {text("copyToNew")}
        </Button>
      </div>
      <PopupQuestion
        open={asked() !== undefined}
        title={text("askCopyTitle", { timetable: lastAsked() })}
        description={text("askEditText", {
          timetable: lastAsked(),
          profile,
        })}
        action={text("copy")}
        onAction={() => copy(asked())}
        cancel={text("cancel")}
        onCancel={() => void setAsked(undefined)}
        class="wrap-anywhere"
      />
    </PopupDialog>
  );
}
