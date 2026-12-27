import { CalendarPlus, CalendarRange, Trash2 } from "@lucide/solid";
import { Dynamic } from "@solidjs/web";
import { createUniqueId, flush, For, Show } from "solid-js";

import { hideMissed } from "~/components/late-popup";
import { Expand } from "~/components/ohmtools/expand";
import { IconButton } from "~/components/ohmtools/icon-button";
import { Button } from "~/components/ui/button";
import { isUsableDay } from "~/lib/days";
import { daysOf, nextDate, withDays } from "~/lib/lesson/dates";
import type { DateFields } from "~/lib/lesson/form";
import { late } from "~/lib/ohmtools/late";
import classes from "~/lib/texts/classes.json";
import time from "~/lib/texts/time.json";
import { dateWithDay } from "~/lib/time/labels";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { Labelled, Problem } from "./labelled";
import type { Form } from "./lesson-form";
import type { Offers } from "./offers";
import { PartedInput } from "~/components/parted-input";
import { SlotFields } from "./slot-fields";

const text = textsOf(classes);
const sayTime = textsOf(time);
const calendar = late(() => import("~/components/ui/calendar"));

/** The calendar. Where it does not come, its place folds up again. */
function Days(props: {
  picked: string[];
  onPick: (days: string[], place: HTMLElement) => void;
  fold: () => void;
}) {
  const { now } = useApp();
  let place!: HTMLDivElement;
  hideMissed(() => !calendar(), props.fold);
  return (
    <div ref={place} class="min-h-64">
      <Dynamic
        component={calendar()?.Calendar}
        mode="multiple"
        value={props.picked}
        onValueChange={(days: string[]) => props.onPick(days, place)}
        today={now().day}
        defaultMonth={props.picked.at(-1)?.slice(0, 7)}
        // Its eight columns fit the page with large text, too.
        class="p-0 whitespace-nowrap [--cell-size:min(--spacing(8),calc((100vw-2rem)/8))]"
      />
    </div>
  );
}

function nameOfRemove({ day, start }: DateFields) {
  if (!isUsableDay(day)) return text("removeDate");
  const date = `${dateWithDay(day, sayTime)} ${start}`.trim();
  return text("removeDateOf", { date });
}

export function DateList(props: { form: Form; offers: Offers }) {
  const { now } = useApp();
  const problemId = createUniqueId();
  const dates = () => props.form.fields().dates;
  const change = (place: number, changes: Partial<DateFields>) =>
    props.form.change({
      dates: dates().with(place, { ...dates()[place], ...changes }),
    });
  const problem = () => props.form.problem("dates");
  let list: HTMLDivElement | undefined;

  /** The rows grow and shrink above what is pressed: it stays under the finger. */
  const changeAbove = (pressed: HTMLElement, dates: DateFields[]) => {
    const topOf = () => pressed.getBoundingClientRect().top;
    const before = topOf();
    props.form.change({ dates });
    // Shown while the calendar still asks, its answer would count as none.
    queueMicrotask(() => {
      flush();
      // On a phone's page the popup scrolls, elsewhere the form.
      for (const scroller of ["form", "[data-popup-scroller]"])
        pressed.closest(scroller)!.scrollTop += topOf() - before;
    });
  };

  const remove = (place: number) => {
    props.form.change({ dates: dates().toSpliced(place, 1) });
    flush();
    // The bin that takes its place, else the one before, else the button that adds one
    const buttons = [
      ...list!.querySelectorAll<HTMLElement>("li [data-removes], [data-adds]"),
    ];
    buttons[Math.min(place, Math.max(0, dates().length - 1))].focus();
  };

  return (
    <div
      ref={(element) => (list = element)}
      class="flex flex-col items-start gap-2"
    >
      <Show when={dates().length > 0}>
        <ul aria-label={text("dates")} class="w-full divide-y">
          <For each={dates()} keyed={false}>
            {(date, i) => (
              <li class="flex flex-col gap-2 py-3 first:pt-0">
                <div class="flex items-end gap-2">
                  <Labelled
                    label={text("date")}
                    problem={props.form.problem(`${i}.day`)}
                  >
                    <PartedInput
                      type="date"
                      value={date().day}
                      onValueChange={(day) => change(i, { day })}
                    />
                  </Labelled>
                  <IconButton
                    name={nameOfRemove(date())}
                    variant="ghost"
                    data-removes=""
                    onClick={() => remove(i)}
                  >
                    <Trash2 />
                  </IconButton>
                </div>
                <SlotFields
                  form={props.form}
                  offers={props.offers}
                  name={`${i}`}
                  slot={date()}
                  onChange={(changes) => change(i, changes)}
                />
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Problem id={problemId}>{problem()}</Problem>
      <Button
        variant="secondary"
        size="sm"
        data-adds=""
        data-refused={problem() && ""}
        aria-describedby={problemId}
        onClick={({ currentTarget }) =>
          changeAbove(currentTarget, [
            ...dates(),
            nextDate(props.form.fields(), now().day),
          ])
        }
      >
        <CalendarPlus />
        {text(dates().length > 0 ? "addDateWeekLater" : "addDate")}
      </Button>
      <Expand title={text("pickInCalendar")} icon={<CalendarRange />}>
        <Days
          picked={daysOf(dates())}
          onPick={(days, place) =>
            changeAbove(place, withDays(props.form.fields(), days))
          }
          // `Expand` keeps to itself whether it is open.
          fold={() =>
            list!
              .querySelector<HTMLElement>("button[aria-expanded=true]")
              ?.click()
          }
        />
      </Expand>
    </div>
  );
}
