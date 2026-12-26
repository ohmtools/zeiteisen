import {
  Clock,
  Copy,
  EyeOff,
  Hand,
  Info,
  Layers,
  MapPin,
  Pencil,
  StickyNote,
  User,
} from "@lucide/solid";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createEffect, createMemo, flush, For, Show } from "solid-js";

import { LinesInNotes, MentionInNotes } from "~/components/notes/mentions";
import { Button } from "~/components/ui/button";
import { buildingOf } from "~/lib/buildings";
import { nameInFull, rhythmOf, whenOf } from "~/lib/grid/details";
import type { Meeting } from "~/lib/grid/grid";
import { KIND_NAMES } from "~/lib/grid/kinds";
import { colourOf, isUnclear, kindsText } from "~/lib/grid/texts";
import { switched } from "~/lib/groups/picks";
import { writtenGroup } from "~/lib/model/groups";
import { sameLesson } from "~/lib/model/lesson";
import { moduleOf } from "~/lib/modules";
import { focusIsLost } from "~/lib/ohmtools/last-used";
import common from "~/lib/texts/common.json";
import details from "~/lib/texts/details.json";
import { timesText } from "~/lib/time/labels";
import { useApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { sayTime } from "~/state/say-time";
import { focusGrid, focusLesson } from "./focus";
import { GridPopup } from "./grid-popup";
import { KIND_COLOURS } from "./kind-colours";
import { elementOf } from "./shown-blocks";

const text = textsOf({ ...details, ...common });

/** Of the class that was pressed, or the list of those that share a block */
export function Details() {
  const { open } = useApp();
  const popup = open.popupOf("details");
  const ids = () => popup.last()?.meetings.map(({ id }) => id) ?? [];
  const blockOf = (ids: string[]) => elementOf(({ id }) => ids.includes(id));
  createEffect(
    () => ({ isOpen: popup.isOpen(), ids: ids() }),
    ({ isOpen, ids }, before) => {
      if (!before?.isOpen || isOpen || blockOf(ids)) return;
      // Its block has gone, and nothing else could have the focus back. Later than the drawer, which keeps it.
      const later = setTimeout(() => {
        const popup = document.activeElement?.closest("[data-popup]");
        if (popup || focusIsLost()) focusGrid();
      });
      return () => clearTimeout(later);
    },
  );
  const pick = (picked: Meeting) => {
    const shown = popup.last();
    if (shown && popup.isOpen()) open.show({ ...shown, picked });
  };
  return (
    <GridPopup
      isOpen={popup.isOpen()}
      element={() => blockOf(ids())}
      at={popup.last()?.at}
      hangsAt="press"
      side="right"
      title={
        popup.last()?.picked ? text("classDetails") : sayTime("collectedTitle")
      }
      isTitleHidden={!!popup.last()?.picked}
    >
      <Show
        when={popup.last()?.picked}
        fallback={
          <SameTime meetings={popup.last()?.meetings ?? []} onPick={pick} />
        }
      >
        {(meeting) => <ClassDetails meeting={meeting()} />}
      </Show>
    </GridPopup>
  );
}

/** The classes of a block that has no room for them side by side */
function SameTime(props: {
  meetings: Meeting[];
  onPick: (meeting: Meeting) => void;
}) {
  const { marks } = useApp();
  return (
    <ul class="-mx-2 flex flex-col">
      <For each={props.meetings} keyed={({ id }) => id}>
        {(meeting) => (
          <li>
            <Button
              variant="ghost"
              class="h-auto w-full justify-start gap-3 px-2 text-left"
              onClick={() => props.onPick(meeting())}
            >
              <span
                class={[
                  "size-3 shrink-0 rounded-[3px] border",
                  KIND_COLOURS[colourOf(meeting().lesson.kinds)],
                ]}
              />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="font-semibold whitespace-normal">
                  {meeting().lesson.name}
                </span>
                <span class="font-mono text-xs font-normal text-muted-foreground">
                  {kindsText(meeting().lesson)} · {timesText(meeting())}
                </span>
              </span>
              <Show when={marks()(meeting())}>
                <span role="img" aria-label={sayTime("mentionedInNotes")}>
                  <StickyNote class="text-muted-foreground" />
                </span>
              </Show>
            </Button>
          </li>
        )}
      </For>
    </ul>
  );
}

function ClassDetails(props: { meeting: Meeting }) {
  const app = useApp();
  const { catalog } = useLater();
  const lesson = () => props.meeting.lesson;
  const module = createMemo(() => moduleOf(lesson(), catalog.degreePrograms()));
  const building = createMemo(() =>
    buildingOf(props.meeting.room, catalog.locations()),
  );
  const fullName = () => nameInFull(lesson(), module(), language());
  const rhythm = createMemo(() =>
    rhythmOf(
      props.meeting,
      app.plan.view() === "week" ? app.now() : null,
      sayTime,
    ),
  );
  return (
    <>
      <div class="flex flex-wrap gap-1.5">
        <For each={[...new Set(lesson().kinds)]}>
          {(kind) => (
            <Badge class={KIND_COLOURS[kind]}>{text(KIND_NAMES[kind])}</Badge>
          )}
        </For>
        <Show when={lesson().group}>
          {(group) => (
            <Badge class="border-transparent bg-secondary">
              {sayTime("groupNamed", { group: writtenGroup(group()) })}
            </Badge>
          )}
        </Show>
      </div>
      <div>
        <h3 class="text-base font-semibold">{fullName()}</h3>
        <Show when={fullName() !== lesson().name}>
          <p class="font-mono text-xs text-muted-foreground">{lesson().name}</p>
        </Show>
      </div>
      <div class="flex flex-col gap-3">
        <Row icon={<Clock />}>
          <p class="font-mono">{whenOf(props.meeting, sayTime)}</p>
          <Show when={rhythm()}>
            <p class="text-xs text-muted-foreground">{rhythm()}</p>
          </Show>
          <Show when={isUnclear(lesson())}>
            <p class="text-xs text-warning">{sayTime("periodUnclear")}</p>
          </Show>
        </Row>
        <Show when={props.meeting.lecturer}>
          <Row icon={<User />}>{props.meeting.lecturer}</Row>
        </Show>
        <Show when={props.meeting.room}>
          <Row icon={<MapPin />}>
            <p>
              <span class="font-mono">{props.meeting.room}</span>
              {building()?.name && ` · ${building()?.name}`}
            </p>
            <Show when={building()?.mapsUrl || building()?.siteUrl}>
              <p class="flex gap-3 text-xs">
                <Out href={building()?.mapsUrl}>{text("map")}</Out>
                <Out href={building()?.siteUrl}>{text("campus")}</Out>
              </p>
            </Show>
          </Row>
        </Show>
        <LinesInNotes meeting={props.meeting} />
        <Show when={lesson().isOnDemand}>
          <Row icon={<Hand />}>
            <p>{text("onRequest")}</p>
            <p class="text-xs text-muted-foreground">{text("onRequestHint")}</p>
          </Row>
        </Show>
        <Show when={lesson().note}>
          <Row icon={<StickyNote />}>
            <p class="whitespace-pre-line">{lesson().note}</p>
          </Row>
        </Show>
        <Show when={module()}>
          <Row icon={<Info />}>
            <DescriptionButton meeting={props.meeting} />
          </Row>
        </Show>
      </div>
      <Actions meeting={props.meeting} />
    </>
  );
}

const Badge = (props: { class: string; children: JSX.Element }) => (
  <span
    class={[
      "inline-flex h-5 items-center rounded-sm border px-1.5 text-xs",
      props.class,
    ]}
  >
    {props.children}
  </span>
);

const Row = (props: { icon: JSX.Element; children: JSX.Element }) => (
  <div class="flex gap-3">
    <span class="flex h-5 shrink-0 items-center text-muted-foreground [&_svg]:size-4">
      {props.icon}
    </span>
    <div class="min-w-0 flex-1">{props.children}</div>
  </div>
);

const Out = (props: { href: string | undefined; children: JSX.Element }) => (
  <Show when={props.href}>
    <a
      href={props.href}
      target="_blank"
      rel="noreferrer noopener"
      class="rounded-xs underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {props.children}
    </a>
  </Show>
);

/** The details of a class act once: while they move out their buttons are dead. */
function useClass(meeting: () => Meeting) {
  const app = useApp();
  const isOpen = () => app.open.popup()?.kind === "details";
  return {
    app,
    about: () => {
      const { timetable, place, lesson } = meeting();
      return {
        profile: app.profiles.open().name,
        timetable,
        entry: { place, lesson },
        isChange: true as const,
      };
    },
    /** What an action opens takes the place of the details, else they close first. */
    act: (action: () => void) => () => {
      if (isOpen()) action();
    },
  };
}

function DescriptionButton(props: { meeting: Meeting }) {
  const { app, about, act } = useClass(() => props.meeting);
  return (
    <button
      type="button"
      class="rounded-xs text-left underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={act(() =>
        app.open.show({
          kind: "module",
          about: { ...about(), isChange: false },
        }),
      )}
    >
      {text("moduleDescription")}
    </button>
  );
}

function Actions(props: { meeting: Meeting }) {
  const { app, about, act } = useClass(() => props.meeting);
  const { picks } = useLater();
  const { open, profiles } = app;
  const switchOff = () => {
    const { timetable, place, lesson } = props.meeting;
    open.hide();
    picks.change(timetable, (entries) =>
      entries[place] && sameLesson(entries[place].lesson, lesson)
        ? switched(entries, place, false)
        : entries,
    );
  };
  return (
    <div class="-mx-[calc(0.5rem+1px)] flex flex-col border-t pt-2">
      <MentionInNotes meeting={props.meeting} />
      <Show when={!profiles.open().isLocked}>
        <Action icon={<EyeOff />} onClick={act(switchOff)}>
          {text("switchClassOff")}
        </Action>
        <Action
          icon={<Pencil />}
          onClick={act(() =>
            open.show({
              kind: "lesson",
              about: about(),
              onStored: (lesson) => focusLesson(app, lesson),
            }),
          )}
        >
          {text("editClass")}
        </Action>
        <Action
          icon={<Copy />}
          onClick={act(() => open.show({ kind: "copy", about: about() }))}
        >
          {text("copyClass")}
        </Action>
      </Show>
      <Action
        icon={<Layers />}
        onClick={act(() => {
          const { timetable, lesson } = props.meeting;
          open.hide();
          flush();
          picks.show({ timetable, group: lesson.group });
        })}
      >
        {text("showInGroups")}
      </Action>
    </div>
  );
}

const Action = (props: {
  icon: JSX.Element;
  onClick: ComponentProps<"button">["onClick"];
  children: JSX.Element;
}) => (
  <Button
    variant="ghost"
    class="w-full justify-start gap-3 px-2 [&_svg]:text-muted-foreground"
    onClick={(event) =>
      typeof props.onClick === "function" && props.onClick(event)
    }
  >
    {props.icon}
    {props.children}
  </Button>
);
