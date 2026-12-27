import { Pencil } from "@lucide/solid";
import { For, Show } from "solid-js";

import { SmallButton } from "~/components/small-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { subjectKey } from "~/lib/groups/keys";
import { onlyIn, switched } from "~/lib/groups/picks";
import { groupsOf, lineOf } from "~/lib/groups/subjects";
import type { Cell } from "~/lib/groups/tree";
import { writtenGroup } from "~/lib/model/groups";
import { timetableIn } from "~/lib/profiles/timetables";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { sayTime } from "~/state/say-time";

import { focusInGroups, spots } from "./spots";
import type { OfSubject } from "./subject-row";

const text = textsOf(groups);

/** A line for every entry of the file, also where two are the same */
export function ClassesOfGroup(
  props: OfSubject & { cell: Cell; onSwitched: (line: HTMLElement) => void },
) {
  const { profiles } = useApp();
  const { picks } = useLater();
  return (
    <div class="flex flex-col gap-1">
      <Show when={props.cell.group}>
        {(group) => (
          <div class="flex min-h-6 items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{text("group", { group: writtenGroup(group()) })}</span>
            <Show
              when={
                groupsOf(props.subject).length > 1 && !profiles.open().isLocked
              }
            >
              <Button
                variant="ghost"
                size="xs"
                onClick={() =>
                  picks.change(props.timetable, (entries) =>
                    onlyIn(entries, props.subject.key, group()),
                  )
                }
              >
                {text("onlyThisGroup")}
              </Button>
            </Show>
          </div>
        )}
      </Show>
      <ul class="flex flex-col">
        <For each={props.cell.places}>
          {(place) => <Line {...props} place={place} />}
        </For>
      </ul>
    </div>
  );
}

function Line(
  props: OfSubject & {
    cell: Cell;
    place: number;
    onSwitched: (line: HTMLElement) => void;
  },
) {
  const { open, profiles } = useApp();
  const { picks } = useLater();
  let element!: HTMLLIElement;
  const entry = () => props.entries[props.place];
  const line = () =>
    lineOf(
      entry().lesson,
      sayTime,
      props.cell.places.map((place) => props.entries[place].lesson),
    );
  const isLocked = () => profiles.open().isLocked;
  const edit = () => {
    const { place, timetable } = props;
    const { key } = props.subject;
    open.show({
      kind: "lesson",
      about: {
        profile: profiles.open().name,
        timetable,
        entry: { place, lesson: entry().lesson },
        isChange: true,
      },
      onStored: (stored) => {
        const now =
          stored &&
          timetableIn(profiles.open(), timetable)?.entries[stored.place];
        focusInGroups(
          // Under a new name it is another subject's, whose row is closed.
          ...(now
            ? [spots.pen(stored.place), spots.subject(subjectKey(now.lesson))]
            : []),
          spots.subject(key),
        );
      },
    });
  };
  return (
    <li
      ref={(line) => void (element = line)}
      class="flex min-h-8 items-center gap-2"
    >
      <label class="flex min-w-0 flex-1 items-center gap-2 py-1 text-sm">
        <Checkbox
          checked={entry().isOn}
          disabled={isLocked()}
          onCheckedChange={(isOn) => {
            picks.change(props.timetable, (entries) =>
              switched(entries, props.place, isOn === true),
            );
            props.onSwitched(element);
          }}
        />
        <span class="min-w-0 wrap-anywhere">{line()}</span>
      </label>
      <Show when={!isLocked()}>
        <SmallButton
          name={text("editClass", {
            subject: `${props.subject.name} ${line()}`,
          })}
          data-spot={spots.pen(props.place)}
          onClick={edit}
        >
          <Pencil />
        </SmallButton>
      </Show>
    </li>
  );
}
