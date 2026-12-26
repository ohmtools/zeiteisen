import { CalendarPlus, CalendarRange, Trash2 } from "@lucide/solid";
import { Dynamic } from "@solidjs/web";
import { createUniqueId, flush, For, Show } from "solid-js";

import { Expand } from "~/components/ohmtools/expand";
import { IconButton } from "~/components/ohmtools/icon-button";
import { Button } from "~/components/ui/button";
import { daysOf, nextDate, withDays } from "~/lib/lesson/dates";
import type { DateFields } from "~/lib/lesson/form";
import { late } from "~/lib/ohmtools/late";
import classes from "~/lib/texts/classes.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { Labelled, Problem } from "./labelled";
import type { Form } from "./lesson-form";
import type { Offers } from "./offers";
import { PartedInput } from "./parted-input";
import { SlotFields } from "./slot-fields";

const text = textsOf(classes);
const calendar = late(() => import("~/components/ui/calendar"));

/** The dates of a class that has no rhythm */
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
                    name={text("removeDate")}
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
        onClick={() =>
          props.form.change({
            dates: [...dates(), nextDate(props.form.fields(), now().day)],
          })
        }
      >
        <CalendarPlus />
        {text(dates().length > 0 ? "addDateWeekLater" : "addDate")}
      </Button>
      <Expand title={text("pickInCalendar")} icon={<CalendarRange />}>
        <div class="min-h-64">
          <Dynamic
            component={calendar()?.Calendar}
            mode="multiple"
            value={daysOf(dates())}
            onValueChange={(days: string[]) =>
              props.form.change({ dates: withDays(props.form.fields(), days) })
            }
            defaultMonth={daysOf(dates()).at(-1)?.slice(0, 7)}
            class="p-0 text-center"
          />
        </div>
      </Expand>
    </div>
  );
}
