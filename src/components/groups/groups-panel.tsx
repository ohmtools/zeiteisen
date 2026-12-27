import { Lock, Plus } from "@lucide/solid";
import { createEffect, createMemo, flush, For, Show } from "solid-js";

import { LockButton } from "~/components/header/header-actions";
import { Panel } from "~/components/ohmtools/panel";
import { SmallButton } from "~/components/small-button";
import { Button } from "~/components/ui/button";
import type { CategoryPlace } from "~/lib/groups/places";
import { treeOf } from "~/lib/groups/tree";
import { byName } from "~/lib/model/naming";
import { slideIn } from "~/lib/ohmtools/motion";
import { createStep } from "~/lib/ohmtools/steps";
import { timetableIn } from "~/lib/profiles/timetables";
import groups from "~/lib/texts/groups.json";
import header from "~/lib/texts/header.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { PANEL_COLUMNS } from "~/state/open";

import { CategoryView } from "./category-view";
import { nameOf } from "./ruler";
import { focusInGroups, keepFocusInGroups, spots } from "./spots";
import { TimetableSection } from "./timetable-section";

const text = textsOf({ ...groups, ...header });

export function GroupsPanel() {
  const { open } = useApp();
  const { picks } = useLater();
  const step = createStep();
  keepFocusInGroups();
  const back = () => {
    const left = picks.category();
    picks.closeCategory();
    flush();
    if (left) focusInGroups(spots.category(left.timetable, left.size));
  };
  return (
    <Panel
      {...open.panels.panel("groups")}
      title={picks.category() ? nameOf(picks.category()!) : text("groups")}
      subtitle={picks.category()?.timetable}
      onBack={picks.category() && back}
      {...PANEL_COLUMNS.groups}
      actions={
        <>
          <Show when={!picks.category()}>
            <AddTimetables isSmall />
          </Show>
          <Show when={step() === "narrow"}>
            <LockButton />
          </Show>
        </>
      }
    >
      <Content />
    </Panel>
  );
}

function AddTimetables(props: { isSmall?: boolean }) {
  const { open, profiles } = useApp();
  const add = (onStored?: () => void) =>
    open.show({
      kind: "picker",
      about: { profile: profiles.open().name, isChange: true },
      onStored,
    });
  return (
    <Show
      when={props.isSmall}
      fallback={
        <Button
          disabled={profiles.open().isLocked}
          onClick={() => add(focusInGroups)}
        >
          <Plus />
          {text("addTimetables")}
        </Button>
      }
    >
      <SmallButton
        name={text("addTimetables")}
        class="size-9"
        disabled={profiles.open().isLocked}
        onClick={() => add()}
      >
        <Plus />
      </SmallButton>
    </Show>
  );
}

function Content() {
  const { profiles } = useApp();
  const { picks } = useLater();
  let content!: HTMLDivElement;

  const timetables = createMemo(() =>
    profiles.open().timetables.toSorted((a, b) => byName(a.name, b.name)),
  );
  const isInCategory = createMemo(() => picks.category() !== undefined);
  createEffect(isInCategory, (isIn, wasIn) => {
    if (wasIn === !isIn) slideIn(content, isIn ? 1 : -1, { distance: 32 });
  });

  return (
    <div
      ref={(div) => void (content = div)}
      data-groups=""
      class="flex flex-1 flex-col"
    >
      <Show when={profiles.open().isLocked}>
        <Locked />
      </Show>
      <Show
        when={picks.category()}
        fallback={
          <Show when={timetables().length > 0} fallback={<NoTimetable />}>
            <div class="divide-y">
              <For each={timetables()} keyed={({ name }) => name}>
                {(timetable) => <TimetableSection timetable={timetable()} />}
              </For>
            </div>
          </Show>
        }
      >
        {(place) => <OpenCategory place={place()} />}
      </Show>
    </div>
  );
}

function OpenCategory(props: { place: CategoryPlace }) {
  const { profiles } = useApp();
  const timetable = () => timetableIn(profiles.open(), props.place.timetable);
  const category = createMemo(() =>
    treeOf(timetable()?.entries ?? []).find(
      ({ size }) => size === props.place.size,
    ),
  );
  return (
    <Show when={category()}>
      {(category) => (
        <CategoryView
          timetable={props.place.timetable}
          entries={timetable()?.entries ?? []}
          category={category()}
        />
      )}
    </Show>
  );
}

function Locked() {
  const { profiles } = useApp();
  return (
    <div class="mt-2 mb-2 flex flex-col items-start gap-3 rounded-lg bg-muted p-3 text-sm">
      <p class="flex gap-2 text-muted-foreground">
        <Lock class="mt-0.5 size-4 shrink-0" />
        {text("profileIsLocked")}
      </p>
      <Button variant="secondary" size="sm" onClick={profiles.toggleLock}>
        {text("unlock")}
      </Button>
    </div>
  );
}

const NoTimetable = () => (
  <div class="flex flex-1 flex-col items-center justify-center gap-4 text-center text-sm text-balance text-muted-foreground">
    {text("noTimetableYet")}
    <AddTimetables />
  </div>
);
