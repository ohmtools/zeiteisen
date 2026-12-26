import { ChevronRight, Square, SquareCheck, SquareMinus } from "@lucide/solid";
import { Dynamic } from "@solidjs/web";
import { Show } from "solid-js";

import { SmallButton } from "~/components/small-button";
import { pressedCategory } from "~/lib/groups/picks";
import { type Category, isNothingOn, shareOfCategory } from "~/lib/groups/tree";
import groups from "~/lib/texts/groups.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";

import { Hint } from "./hint";
import { nameOf, PRESSED, Ruler } from "./ruler";
import { spots } from "./spots";

const text = textsOf(groups);

const ICONS = { all: SquareCheck, some: SquareMinus, none: Square };

/** A category in the overview: its groups, a switch for all of them and the way into its view */
export function CategoryRow(props: { timetable: string; category: Category }) {
  const { profiles } = useApp();
  const { picks } = useLater();
  const share = () => shareOfCategory(props.category);
  return (
    <div class="flex flex-col gap-2">
      <div class="flex min-h-8 items-center gap-1">
        <span class="min-w-0 flex-1 truncate text-sm font-medium">
          {nameOf(props.category)}
        </span>
        <Show when={props.category.size !== null && share()}>
          {(share) => (
            <SmallButton
              name={text(
                share() === "all" ? "deselectAllGroups" : "selectAllGroups",
                { category: props.category.size! },
              )}
              aria-pressed={PRESSED[share()]}
              disabled={profiles.open().isLocked}
              class="aria-pressed:bg-transparent aria-pressed:hover:bg-muted dark:aria-pressed:bg-transparent"
              onClick={() =>
                picks.change(props.timetable, (entries) =>
                  pressedCategory(entries, props.category.size!),
                )
              }
            >
              <Dynamic component={ICONS[share()]} />
            </SmallButton>
          )}
        </Show>
        <SmallButton
          name={
            props.category.size === null
              ? text("openClassesWithoutGroup")
              : text("openCategory", { category: props.category.size })
          }
          data-spot={spots.category(props.timetable, props.category.size)}
          class="-mr-2"
          onClick={() =>
            picks.openCategory({
              timetable: props.timetable,
              size: props.category.size,
            })
          }
        >
          <ChevronRight />
        </SmallButton>
      </div>
      <Ruler timetable={props.timetable} category={props.category} />
      <Show when={isNothingOn(props.category)}>
        <Hint>
          {text(
            props.category.size === null ? "everyClassOff" : "noGroupPicked",
          )}
        </Hint>
      </Show>
    </div>
  );
}
