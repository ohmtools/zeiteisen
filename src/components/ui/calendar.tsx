// ohmtools/design: solid/src/components/ui/calendar.tsx (copied by `ohmtools-design add`, do not edit)
import { ChevronLeft, ChevronRight } from "@lucide/solid";
import * as CalendarPrimitive from "@ui-sdk/solid/calendar";
import { For, Show, useContext } from "solid-js";

import { buttonVariants } from "~/components/ui/button";
import { isoWeek } from "~/lib/ohmtools/iso-week";
import { WordsContext } from "~/lib/ohmtools/words-context";
import { cn } from "~/lib/utils";

/** Days are written like `2026-12-10`, months like `2026-12` */
type CalendarProps = (
  | {
      mode?: "single";
      value: string | null;
      onValueChange: (day: string) => void;
    }
  | {
      mode: "multiple";
      value: readonly string[];
      onValueChange: (days: string[]) => void;
    }
) & {
  /** For an app that stays open over midnight; without it the day on which the calendar appeared */
  today?: string;
  /** The month shown first; without it that of the picked day, or today's */
  defaultMonth?: string;
  /** A look of its own for a day, with a ground */
  dayClass?: (day: string) => string | undefined;
  class?: string;
};

const Calendar = (props: CalendarProps) => {
  const words = useContext(WordsContext);
  return (
    <CalendarPrimitive.Calendar
      mode={props.mode}
      value={props.value as string | string[] | null}
      onValueChange={(value) =>
        (props.onValueChange as (value: unknown) => void)(value)
      }
      today={props.today}
      defaultMonth={props.defaultMonth}
      locale={words().locale}
      weekStartsOn={1}
      weekdayFormat="two-letter"
      class={cn(
        "p-3 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(8)] w-fit max-w-full",
        props.class,
      )}
    >
      {/* Eight cells wide where there is room; with a larger font on a phone only as wide as that */}
      <div class="flex w-[calc(8*var(--cell-size))] max-w-full min-w-full items-center">
        <CalendarPrimitive.CalendarPrevious
          aria-label={words().previousMonth}
          class={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <ChevronLeft />
        </CalendarPrimitive.CalendarPrevious>
        <CalendarPrimitive.CalendarHeading
          render={(month) => <div {...month} />}
          class="flex-1 text-center text-sm font-medium"
        />
        <CalendarPrimitive.CalendarNext
          aria-label={words().nextMonth}
          class={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <ChevronRight />
        </CalendarPrimitive.CalendarNext>
      </div>
      {/* A column's part of the width limits the font: larger, the numbers would run into one another. */}
      <div class="@container -mb-2">
        <CalendarPrimitive.CalendarGrid class="w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-2 whitespace-nowrap">
          {(month) => (
            <>
              <CalendarPrimitive.CalendarWeekdays>
                {(index) => (
                  <>
                    <Show when={index === 0}>
                      <td />
                    </Show>
                    <CalendarPrimitive.CalendarWeekday
                      index={index}
                      class="text-center text-[length:min(var(--text-xs),7cqw)] leading-4 font-normal text-muted-foreground"
                    />
                  </>
                )}
              </CalendarPrimitive.CalendarWeekdays>
              {/* UI SDK's `CalendarWeeks` warns of its own rows as the month before comes in. */}
              <tbody>
                <For each={month.weeks} keyed={mondayOf}>
                  {(week) => (
                    <tr>
                      <th
                        scope="row"
                        aria-label={`${words().week} ${isoWeek(mondayOf(week()))}`}
                        class="text-center text-[length:min(var(--text-xs),7cqw)] leading-4 font-normal text-muted-foreground"
                      >
                        {isoWeek(mondayOf(week()))}
                      </th>
                      {/* UI SDK warns of a day that leaves the month as the month is turned: it is made anew. */}
                      <For
                        each={week()}
                        keyed={(day) => `${day.date} ${day.outside}`}
                      >
                        {(cell) => (
                          <CalendarPrimitive.CalendarDay
                            value={cell().date}
                            class={(day) =>
                              dayLook(day, props.dayClass?.(cell().date))
                            }
                          />
                        )}
                      </For>
                    </tr>
                  )}
                </For>
              </tbody>
            </>
          )}
        </CalendarPrimitive.CalendarGrid>
      </div>
    </CalendarPrimitive.Calendar>
  );
};

const mondayOf = (week: readonly CalendarPrimitive.CalendarGridCell[]) =>
  week[0]!.date;

const dayLook = (day: CalendarPrimitive.CalendarDayState, own?: string) =>
  cn(
    "h-(--cell-size) rounded-(--cell-radius) border border-transparent p-0 text-center text-[length:min(var(--text-sm),8.5cqw)] leading-5 outline-none select-none focus-visible:relative focus-visible:z-10 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
    day.outside && "text-muted-foreground",
    day.today && "bg-muted text-foreground",
    day.selected && "bg-primary text-primary-foreground",
    day.disabled && "opacity-50",
    own ??
      (!day.selected &&
        "hover:bg-muted hover:text-foreground dark:hover:bg-muted/50"),
  );

export { Calendar, type CalendarProps };
