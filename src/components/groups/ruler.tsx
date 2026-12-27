import { createEffect, createMemo, For, onCleanup, Show } from "solid-js";

import { groupKey } from "~/lib/groups/keys";
import { pressed } from "~/lib/groups/picks";
import {
  type Category,
  type Cell,
  partlyOn,
  type Share,
} from "~/lib/groups/tree";
import { writtenGroup } from "~/lib/model/groups";
import { wantsLessMotion } from "~/lib/ohmtools/motion";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { useLater } from "~/state/later";

const text = textsOf(groups);

export const PRESSED = { all: "true", some: "mixed", none: "false" } as const;

const LOOK: Record<Share, string> = {
  all: "border-transparent bg-background font-semibold shadow-sm dark:border-input dark:bg-input/30",
  some: "border-dashed border-muted-foreground/50",
  none: "border-transparent text-muted-foreground",
};

export const nameOf = ({ size }: Pick<Category, "size">) =>
  size === null
    ? text("classesWithoutGroup")
    : text("category", { category: size });

/**
 * The groups of a category as equal parts of one width. All rulers are equally wide: what lies below each other
 * in two of them has students in common.
 */
export function Ruler(props: { timetable: string; category: Category }) {
  const count = () => props.category.cells.length;
  const partly = () =>
    new Intl.ListFormat(language()).format(
      partlyOn(props.category).map(writtenGroup),
    );
  return (
    <>
      <div
        role="group"
        aria-label={nameOf(props.category)}
        class="@container rounded-lg bg-muted p-[3px]"
      >
        <div
          class="grid"
          style={{
            "grid-template-columns": `repeat(${count()}, minmax(0, 1fr))`,
            "font-size": `clamp(0.5625rem, calc(30cqw / ${count()}), 0.875rem)`,
          }}
        >
          <For each={props.category.cells} keyed={false}>
            {(cell) => <RulerCell timetable={props.timetable} cell={cell()} />}
          </For>
        </div>
      </div>
      <Show when={partly()}>
        <p class="text-xs text-muted-foreground">
          {text("partlyPicked", { groups: partly() })}
        </p>
      </Show>
    </>
  );
}

function RulerCell(props: { timetable: string; cell: Cell }) {
  const { profiles } = useApp();
  const { picks } = useLater();
  let button!: HTMLButtonElement;

  const isEmpty = () => props.cell.places.length === 0;
  const name = () => {
    const { group } = props.cell;
    return group ? writtenGroup(group) : text("allClassesWithoutGroup");
  };
  const place = () => ({ timetable: props.timetable, group: props.cell.group });
  let hasPointed = false;
  const point = () => {
    hasPointed = true;
    picks.point(isEmpty() ? undefined : place());
  };
  const unpoint = () => {
    hasPointed = false;
    picks.point(undefined);
  };
  // What goes sends no "leave".
  onCleanup(() => hasPointed && unpoint());

  const shown = createMemo(() => {
    const now = picks.shown();
    return now?.timetable === props.timetable &&
      groupKey(now) === groupKey(props.cell)
      ? now
      : undefined;
  });
  createEffect(shown, (now) => {
    const scroller = button.closest("[data-cover-scroller]");
    if (!now || !scroller) return;
    const [cell, all] = [button, scroller].map((one) =>
      one.getBoundingClientRect(),
    );
    scroller.scrollBy({
      top: cell.top - all.top - (all.height - cell.height) / 2,
      behavior: now.isAtOnce || wantsLessMotion() ? "instant" : "smooth",
    });
  });

  return (
    // A disabled button hears no pointer.
    <div
      class="relative"
      onPointerEnter={(event) => event.pointerType === "mouse" && point()}
      onPointerLeave={unpoint}
    >
      <button
        ref={(cell) => void (button = cell)}
        type="button"
        aria-label={name()}
        title={name()}
        aria-pressed={PRESSED[props.cell.share]}
        disabled={isEmpty() || profiles.open().isLocked}
        onClick={() =>
          picks.change(props.timetable, (entries) =>
            pressed(entries, props.cell.group),
          )
        }
        onFocus={() => button.matches(":focus-visible") && point()}
        onBlur={unpoint}
        class={[
          "flex h-7.5 w-full items-center justify-center rounded-md border outline-none transition-all duration-200 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95",
          props.cell.group && "font-mono",
          LOOK[props.cell.share],
          { "opacity-40": isEmpty() },
        ]}
      >
        {props.cell.group?.index ?? text("allClasses")}
      </button>
      <Show when={shown()}>
        <div class="pointer-events-none absolute inset-0 animate-pulse rounded-md ring-2 ring-foreground ring-inset forced-colors:outline-2 forced-colors:outline-[CanvasText] forced-colors:outline-solid motion-reduce:animate-none" />
      </Show>
    </div>
  );
}
