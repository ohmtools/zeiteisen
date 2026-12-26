import { FilePlus } from "@lucide/solid";
import { createMemo, createSignal, For } from "solid-js";

import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { PopupQuestion } from "~/components/ohmtools/popup-question";
import { Button } from "~/components/ui/button";
import { isStillThere } from "~/lib/about";
import { lessonAdded, timetableIn } from "~/lib/lesson/changes";
import { byName } from "~/lib/model/naming";
import type { Timetable } from "~/lib/model/profile";
import { labelOf } from "~/lib/notes/link";
import { toast } from "~/lib/ohmtools/toasts";
import { changed } from "~/lib/profiles/held";
import { emptyTimetable, timetablesAdded } from "~/lib/profiles/steps";
import classes from "~/lib/texts/classes.json";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { LONG } from "./long";

const text = textsOf(classes);
const groupsText = textsOf(groups);

/** Asks in which timetable the copy of a class goes, and copies it with one press. */
export function CopyDialog() {
  const { open, profiles } = useApp();
  const popup = open.popupOf("copy");
  /** By name; while it moves out, those of before */
  const timetables = createMemo<Timetable[]>((before = []) => {
    if (!popup.isOpen()) return before;
    const { profile } = popup.last()!.about;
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
    const { profile, entry } = popup.last()!.about;
    const { lesson } = entry;
    setAsked(undefined);
    open.hide();
    const done = profiles.apply(
      changed(
        profile,
        into === undefined
          ? timetablesAdded([
              {
                ...emptyTimetable(groupsText("newTimetableName")),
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
      duration: LONG,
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
  const once = (press: () => void) => () => popup.isOpen() && press();

  return (
    <PopupDialog
      open={popup.isOpen()}
      title={text("copyTitle")}
      description={text("copyText", {
        subject: popup.last() ? labelOf(popup.last()!.about.entry.lesson) : "",
      })}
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
          profile: popup.last()?.about.profile ?? "",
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
